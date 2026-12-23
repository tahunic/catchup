"""The news brief. A workflow: the steps are fixed and code decides the order."""

import psycopg
from pydantic import BaseModel

from . import collect, prompts, web
from .embed import Embedder
from .llm import LLM
from .models import Draft, NewsDraft, Source
from .publish import publish
from .review import format_sources, gate
from .tracing import Tracer

MIN_SCORE = 6
MAX_STORIES = 5
MIN_STORIES = 3
MAX_PER_SOURCE = 2
BATCH = 40


class Rating(BaseModel):
    id: int
    score: int
    topic_id: str


class Ratings(BaseModel):
    items: list[Rating]


def run(conn: psycopg.Connection, tracer: Tracer, llm: LLM, embed: Embedder) -> tuple[str, str]:
    items = collect.fetch_all(tracer)
    with tracer.span("embed and deduplicate", f"{len(items)} items") as span:
        span.output = f"{collect.store(conn, items, embed)} new items"

    topics = {t["id"]: t["title"] for t in conn.execute("select id, title from topics")}
    triage(conn, llm, topics)
    sources = pick(conn, tracer)
    if len(sources) < MIN_STORIES:
        tracer.finish("skipped", f"Only {len(sources)} stories were worth your time.")
        return "skipped", ""

    draft = write(llm, topics, sources)
    draft, passed = gate(
        llm,
        draft,
        set(topics),
        lambda old, notes: write(llm, topics, sources, previous=old, notes=notes),
    )
    return publish(conn, tracer, draft, embed, passed)


def triage(conn: psycopg.Connection, llm: LLM, topics: dict[str, str]) -> None:
    waiting = conn.execute(
        """select id, source, title, summary from items
           where score is null and duplicate_of is null and published_at > now() - interval '7 days'
           order by id"""
    ).fetchall()
    for start in range(0, len(waiting), BATCH):
        batch = waiting[start : start + BATCH]
        listing = "\n".join(
            f"{i['id']}. [{i['source']}] {i['title']}. {i['summary'][:300]}" for i in batch
        )
        ratings = llm.ask(
            "triage",
            Ratings,
            model=llm.settings.model_fast,
            system=prompts.TRIAGE,
            prompt=f"Topics: {', '.join(topics)}\n\nItems:\n{listing}",
        )
        ids = {i["id"] for i in batch}
        for rating in ratings.items:
            if rating.id in ids:
                conn.execute(
                    "update items set score = %s, topic_id = %s where id = %s",
                    (
                        min(10, max(0, rating.score)),
                        rating.topic_id if rating.topic_id in topics else None,
                        rating.id,
                    ),
                )


def pick(conn: psycopg.Connection, tracer: Tracer) -> list[Source]:
    """Best stories first, at most two per outlet, only those whose text can be read."""
    candidates = conn.execute(
        """select id, url, source, title, summary from items
           where score >= %s and duplicate_of is null and used_in is null
             and published_at > now() - interval '7 days'
           order by score desc, published_at desc limit 25""",
        (MIN_SCORE,),
    ).fetchall()
    chosen: list[Source] = []
    per_source: dict[str, int] = {}
    for item in candidates:
        if len(chosen) == MAX_STORIES:
            break
        if per_source.get(item["source"], 0) >= MAX_PER_SOURCE:
            continue
        try:
            with tracer.span("read article", item["url"]) as span:
                text = web.read_article(item["url"])
                span.output = text
        except Exception:
            continue  # the span already recorded the error
        if len(text) < 400:
            continue
        chosen.append(Source(item["title"], item["url"], text, item["id"]))
        per_source[item["source"]] = per_source.get(item["source"], 0) + 1
    return chosen


def write(
    llm: LLM,
    topics: dict[str, str],
    sources: list[Source],
    previous: Draft | None = None,
    notes: str = "",
) -> Draft:
    prompt = f"Topic ids: {', '.join(topics)}\n\n{format_sources(sources)}"
    if previous:
        prompt += (
            f"\n\nYour previous draft:\n{previous.body_md}\n\n{previous.quiz.model_dump_json()}"
            f"\n\nAn editor found these problems. Fix all of them:\n{notes}"
        )
    result = llm.ask(
        "rewrite" if previous else "write",
        NewsDraft,
        model=llm.settings.model_smart,
        system=prompts.NEWS,
        prompt=prompt,
    )
    body = "\n\n".join(
        f"## {s.headline}\n\n{s.what_happened} {''.join(f'[{n}]' for n in s.sources)}\n\n"
        f"**Why it matters to you:** {s.why_it_matters}"
        for s in result.stories
    )
    return Draft("news", result.title, result.dek, body, result.quiz, sources)

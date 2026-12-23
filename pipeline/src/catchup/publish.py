import json
import re
import unicodedata

import psycopg

from .db import vector
from .embed import Embedder
from .models import Draft, shuffled
from .tracing import Tracer

WORDS_PER_MINUTE = 200


def slugify(text: str) -> str:
    ascii_text = unicodedata.normalize("NFKD", text).encode("ascii", "ignore").decode().lower()
    return re.sub(r"[^a-z0-9]+", "-", ascii_text).strip("-")[:70].rstrip("-") or "issue"


def reading_minutes(body: str) -> int:
    return max(1, round(len(body.split()) / WORDS_PER_MINUTE))


def link_related(conn: psycopg.Connection, issue_id: int) -> None:
    """Links an issue to the lessons closest to it in meaning."""
    conn.execute(
        """insert into related_issues (issue_id, related_id, similarity)
           select a.id, b.id, 1 - (a.embedding <=> b.embedding)
           from issues a join issues b on b.id <> a.id and b.kind = 'lesson'
                and b.status = 'published' and b.embedding is not null
           where a.id = %s and a.embedding is not null
             and 1 - (a.embedding <=> b.embedding) > 0.6
           order by a.embedding <=> b.embedding limit 2
           on conflict do nothing""",
        (issue_id,),
    )


def publish(
    conn: psycopg.Connection, tracer: Tracer, draft: Draft, embed: Embedder, passed: bool
) -> tuple[str, str]:
    """Saves the draft. A rejected one is kept so you can see why, but readers never get it."""
    status = "published" if passed else "rejected"
    slug = f"{slugify(draft.title)}-{tracer.run_id}"
    vec = vector(embed([f"{draft.title}. {draft.dek}"])[0])
    with conn.transaction():
        issue_id = conn.execute(
            """insert into issues (kind, slug, title, dek, body_md, topic_id, reading_minutes,
                                   status, eval, run_id, embedding)
               values (%s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s::vector) returning id""",
            (
                draft.kind,
                slug,
                draft.title,
                draft.dek,
                draft.body_md,
                draft.topic_id,
                reading_minutes(draft.body_md),
                status,
                json.dumps(draft.eval),
                tracer.run_id,
                vec,
            ),
        ).fetchone()["id"]
        for n, source in enumerate(draft.sources, 1):
            conn.execute(
                "insert into issue_sources values (%s, %s, %s, %s)",
                (issue_id, n, source.title, source.url),
            )
            if passed and source.item_id:
                conn.execute(
                    "update items set used_in = %s where id = %s", (issue_id, source.item_id)
                )
        for position, question in enumerate(draft.quiz.choices, 1):
            options, correct = shuffled(question)
            conn.execute(
                """insert into questions (issue_id, topic_id, position, kind, prompt, options,
                                          correct_index, explanation)
                   values (%s, %s, %s, 'choice', %s, %s, %s, %s)""",
                (
                    issue_id,
                    _topic(conn, question.topic_id),
                    position,
                    question.prompt,
                    json.dumps(options),
                    correct,
                    question.explanation,
                ),
            )
        last = draft.quiz.open
        conn.execute(
            """insert into questions (issue_id, topic_id, position, kind, prompt, model_answer,
                                      explanation)
               values (%s, %s, 5, 'open', %s, %s, %s)""",
            (
                issue_id,
                _topic(conn, last.topic_id),
                last.prompt,
                last.model_answer,
                last.explanation,
            ),
        )
        if passed:
            link_related(conn, issue_id)
    note = draft.title if passed else f"Failed the quality check: {draft.title}"
    tracer.finish(status, note, issue_id)
    return status, slug


def _topic(conn: psycopg.Connection, topic_id: str) -> str:
    """A rejected draft may name a topic that does not exist. Keep it readable on the Runs page."""
    row = conn.execute(
        "select id from topics order by id = %s desc, position limit 1", (topic_id,)
    ).fetchone()
    return row["id"]

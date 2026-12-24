"""The Sunday lesson. An agent: the model decides what to search and read before it writes."""

from collections.abc import Callable
from typing import Any

import anthropic
import psycopg

from . import prompts, web
from .db import vector
from .embed import Embedder
from .llm import LLM
from .models import Draft, LessonDraft, Source
from .publish import publish
from .review import gate
from .tracing import Tracer

MAX_STEPS = 16
MAX_PAGES = 5
MAX_SEARCHES = 5


def choose_topic(conn: psycopg.Connection, owner_email: str) -> dict[str, Any]:
    """The topic you know least about, weighted by job demand, once you have its prerequisites.

    Topics without a weekly lesson come first. After that the cycle starts again. Course lessons
    do not count here, because every topic has one.
    """
    rows = conn.execute(
        """select t.*, coalesce(m.score, 0) as mastery,
                  (select count(*) from issues i where i.topic_id = t.id and not i.in_course
                   and i.kind = 'lesson' and i.status = 'published') as lessons
           from topics t
           left join users u on u.email = %s
           left join mastery m on m.topic_id = t.id and m.user_id = u.id
           order by t.position""",
        (owner_email,),
    ).fetchall()
    if not rows:
        raise SystemExit("No topics yet. Run `catchup seed` first.")
    ready = {r["id"] for r in rows if r["lessons"] or r["mastery"] >= 0.5}
    return min(
        rows,
        key=lambda r: (
            r["lessons"],
            not set(r["prerequisites"]) <= ready,
            -r["demand"] * (1 - r["mastery"]),
            r["position"],
        ),
    )


class Research:
    """The tools the agent may use, and everything it has read so far."""

    def __init__(self, conn: psycopg.Connection, tracer: Tracer, embed: Embedder):
        self.conn, self.tracer, self.embed = conn, tracer, embed
        self.pages: list[Source] = []
        # Only addresses that came from a search or the library can be opened. A page that tries
        # to steer the agent to an address of its own gets nowhere.
        self.allowed: dict[str, str] = {}
        self.tools: dict[str, Callable[..., str]] = {
            "search_library": self.search_library,
            "read_page": self.read_page,
        }

    def search_library(self, query: str) -> str:
        vec = vector(self.embed([query])[0])
        issues = self.conn.execute(
            """select title, dek from issues where status = 'published' and embedding is not null
               order by embedding <=> %s::vector limit 4""",
            (vec,),
        ).fetchall()
        items = self.conn.execute(
            """select title, url from items where embedding is not null and duplicate_of is null
               order by embedding <=> %s::vector limit 6""",
            (vec,),
        ).fetchall()
        for item in items:
            self.allowed[item["url"]] = item["title"]
        return (
            "Already published:\n"
            + "\n".join(f"- {i['title']}: {i['dek']}" for i in issues)
            + "\n\nCollected news:\n"
            + "\n".join(f"- {i['title']} {i['url']}" for i in items)
        )

    def read_page(self, url: str) -> str:
        for n, page in enumerate(self.pages, 1):
            if page.url == url:
                return f"You already read this. It is source [{n}]."
        if len(self.pages) >= MAX_PAGES:
            raise ValueError("Page limit reached. Write the lesson with what you have.")
        if url not in self.allowed:
            raise ValueError("Only pages from search_library or web_search results can be opened.")
        text = web.read_article(url)
        if len(text) < 200:
            raise ValueError("That page has no readable text. Try another one.")
        self.pages.append(Source(self.allowed[url], url, text))
        return f"This is source [{len(self.pages)}].\n<source>\n{text}\n</source>"

    def note_search_results(self, reply: Any) -> None:
        for block in reply.content:
            if block.type == "web_search_tool_result" and isinstance(block.content, list):
                for hit in block.content:
                    self.allowed[hit.url] = hit.title

    def call(self, name: str, arguments: dict[str, Any]) -> tuple[str, bool]:
        """Runs a tool. Errors go back to the model as text, so it can try something else."""
        try:
            with self.tracer.span(f"tool {name}", str(arguments)) as span:
                span.output = self.tools[name](**arguments)
                return span.output, False
        except Exception as error:
            return f"Error: {error}", True


def tool_list() -> list[dict[str, Any]]:
    def text_input(name: str) -> dict[str, Any]:
        return {"type": "object", "properties": {name: {"type": "string"}}, "required": [name]}

    return [
        {"type": "web_search_20250305", "name": "web_search", "max_uses": MAX_SEARCHES},
        {
            "name": "search_library",
            "description": "Find earlier issues and collected news on a subject. "
            "Use it to avoid repeating what the reader already knows.",
            "input_schema": text_input("query"),
        },
        {
            "name": "read_page",
            "description": "Read a page from the search results. Returns its text and the source "
            f"number to cite. At most {MAX_PAGES} pages.",
            "input_schema": text_input("url"),
        },
        {
            "name": "submit_lesson",
            "description": "Hand in the finished lesson. Call it once, after your research.",
            "input_schema": anthropic.transform_schema(LessonDraft),
        },
    ]


def research_and_write(
    llm: LLM, research: Research, messages: list[dict[str, Any]], step: str = "agent"
) -> LessonDraft:
    for turn in range(1, MAX_STEPS + 1):
        reply = llm.create(
            f"{step} step {turn}",
            model=llm.settings.model_smart,
            trace_input=str(messages[-1]["content"]),
            max_tokens=16_000,
            system=prompts.LESSON,
            tools=tool_list(),
            messages=messages,
            cache_control={"type": "ephemeral"},
        )
        messages.append({"role": "assistant", "content": reply.content})
        research.note_search_results(reply)
        if reply.stop_reason in ("refusal", "max_tokens"):
            raise RuntimeError(f"The agent stopped early: {reply.stop_reason}")
        if reply.stop_reason == "pause_turn":
            continue  # a long web search is still going, so send the conversation back

        results, lesson = [], None
        for block in reply.content:
            if block.type != "tool_use":
                continue
            if block.name == "submit_lesson":
                try:
                    if not research.pages:
                        raise ValueError("Read at least one page before you submit.")
                    lesson = LessonDraft.model_validate(block.input)
                    output, failed = "Received.", False
                except ValueError as error:
                    output, failed = f"Error: {error}", True
            else:
                output, failed = research.call(block.name, block.input)
            results.append(
                {
                    "type": "tool_result",
                    "tool_use_id": block.id,
                    "content": output,
                    "is_error": failed,
                }
            )
        messages.append(
            {
                "role": "user",
                "content": results or "Continue. Call submit_lesson when the lesson is ready.",
            }
        )
        if lesson:
            return lesson
    raise RuntimeError(f"The agent did not finish within {MAX_STEPS} steps")


def course_note(course: dict[str, Any] | None) -> str:
    """Readers have the course lesson already, so the weekly one has to add something."""
    if not course:
        return ""
    headings = [line[3:] for line in course["body_md"].splitlines() if line.startswith("## ")]
    return (
        f"\n\nThe reader can already read the course lesson on this topic: {course['title']}. "
        f"{course['dek']} Its sections: {'; '.join(headings)}. Do not repeat it. Go deeper, cover "
        "what it leaves out, or report what has changed in current practice."
    )


def run(
    conn: psycopg.Connection, tracer: Tracer, llm: LLM, embed: Embedder, topic_id: str | None = None
) -> tuple[str, str]:
    if topic_id:
        topic = conn.execute("select * from topics where id = %s", (topic_id,)).fetchone()
        if not topic:
            raise SystemExit(f"Unknown topic {topic_id!r}. See db/seed/topics.yaml.")
    else:
        topic = choose_topic(conn, llm.settings.owner_email)
    topics = [row["id"] for row in conn.execute("select id from topics order by position")]
    course = conn.execute(
        "select title, dek, body_md from issues where in_course and topic_id = %s", (topic["id"],)
    ).fetchone()

    research = Research(conn, tracer, embed)
    messages: list[dict[str, Any]] = [
        {
            "role": "user",
            "content": (
                f"Topic: {topic['title']} ({topic['id']})\n{topic['summary']}\n"
                f"Why it matters: {topic['why']}\n\nTopic ids for the quiz: {', '.join(topics)}"
                + course_note(course)
            ),
        }
    ]

    def to_draft(lesson: LessonDraft) -> Draft:
        return Draft(
            "lesson",
            lesson.title,
            lesson.dek,
            lesson.body_md,
            lesson.quiz,
            list(research.pages),
            topic["id"],
        )

    def rewrite(_: Draft, notes: str) -> Draft:
        messages[-1]["content"].append(
            {
                "type": "text",
                "text": "An editor found these problems. Read more if you need to, fix all of them "
                f"and call submit_lesson again:\n{notes}",
            }
        )
        return to_draft(research_and_write(llm, research, messages, "rewrite"))

    draft = to_draft(research_and_write(llm, research, messages))
    draft, passed = gate(llm, draft, set(topics), rewrite)
    return publish(conn, tracer, draft, embed, passed)

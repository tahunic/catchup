"""Loads the topic map, the placement quiz, the course and the sample issues. Safe to run again."""

import json
import random
from typing import Any

import psycopg
import yaml

from .config import ROOT
from .publish import reading_minutes

SEED = ROOT / "db" / "seed"


def seed(conn: psycopg.Connection, samples: bool = True) -> None:
    with conn.transaction():
        for position, topic in enumerate(yaml.safe_load((SEED / "topics.yaml").read_text()), 1):
            conn.execute(
                """insert into topics (id, position, stage, title, summary, why, demand,
                                       prerequisites)
                   values (%s, %s, %s, %s, %s, %s, %s, %s)
                   on conflict (id) do update set position = excluded.position,
                     stage = excluded.stage, title = excluded.title, summary = excluded.summary,
                     why = excluded.why, demand = excluded.demand,
                     prerequisites = excluded.prerequisites""",
                (
                    topic["id"],
                    position,
                    topic["stage"],
                    topic["title"],
                    topic["summary"],
                    topic["why"],
                    topic["demand"],
                    topic.get("prerequisites", []),
                ),
            )
        _questions(conn, None, yaml.safe_load((SEED / "placement.yaml").read_text()))
        # The course is part of the app, so it loads even without the samples.
        for path in sorted((SEED / "course").glob("*.md")):
            _issue(conn, path.read_text(), course=True)
        if samples:
            for path in sorted((SEED / "issues").glob("*.md")):
                _issue(conn, path.read_text())


def parse(text: str) -> tuple[dict[str, Any], str]:
    """Splits a seed issue into its YAML front matter and its Markdown body."""
    _, front, body = text.split("---\n", 2)
    return yaml.safe_load(front), body.strip()


def _issue(conn: psycopg.Connection, text: str, course: bool = False) -> None:
    meta, body = parse(text)
    issue_id = conn.execute(
        """insert into issues (kind, slug, title, dek, body_md, topic_id, reading_minutes, status,
                               is_sample, in_course, published_at)
           values (%s, %s, %s, %s, %s, %s, %s, 'published', %s, %s, coalesce(%s, now()))
           on conflict (slug) do update set title = excluded.title, dek = excluded.dek,
             body_md = excluded.body_md, reading_minutes = excluded.reading_minutes
           returning id""",
        (
            "lesson" if course else meta["kind"],
            meta["slug"],
            meta["title"],
            meta["dek"],
            body,
            meta.get("topic"),
            reading_minutes(body),
            not course,
            course,
            meta.get("published_at"),
        ),
    ).fetchone()["id"]
    for n, source in enumerate(meta["sources"], 1):
        conn.execute(
            """insert into issue_sources values (%s, %s, %s, %s)
               on conflict (issue_id, n)
               do update set title = excluded.title, url = excluded.url""",
            (issue_id, n, source["title"], source["url"]),
        )
    _questions(conn, issue_id, meta["questions"])


def _questions(
    conn: psycopg.Connection, issue_id: int | None, questions: list[dict[str, Any]]
) -> None:
    for position, q in enumerate(questions, 1):
        kind = q.get("kind", "choice")
        options, correct = _mixed(q) if kind == "choice" else (None, None)
        conn.execute(
            """insert into questions (issue_id, topic_id, position, kind, prompt, options,
                                      correct_index, model_answer, explanation)
               values (%s, %s, %s, %s, %s, %s, %s, %s, %s)
               on conflict (coalesce(issue_id, 0), position) do update set
                 topic_id = excluded.topic_id, kind = excluded.kind, prompt = excluded.prompt,
                 options = excluded.options, correct_index = excluded.correct_index,
                 model_answer = excluded.model_answer, explanation = excluded.explanation""",
            (
                issue_id,
                q["topic"],
                position,
                kind,
                q["prompt"],
                json.dumps(options) if options else None,
                correct,
                q.get("model_answer"),
                q["explanation"],
            ),
        )


def _mixed(question: dict[str, Any]) -> tuple[list[str], int]:
    """Shuffles the options the same way every time, so seeding again keeps saved answers valid."""
    options = list(question["options"])
    random.Random(question["prompt"]).shuffle(options)
    return options, options.index(question["options"][question["correct"]])

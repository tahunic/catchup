"""The quality gate. Cheap code checks first, then a second model compares draft and sources."""

import re
from collections.abc import Callable
from typing import Literal

from pydantic import BaseModel

from . import prompts
from .llm import LLM
from .models import Draft, Source

WORDS = {"news": (200, 900), "lesson": (450, 1300)}


class Problem(BaseModel):
    severity: Literal["major", "minor"]
    where: str
    problem: str


class Verdict(BaseModel):
    problems: list[Problem]


def code_checks(draft: Draft, topics: set[str]) -> list[Problem]:
    found: list[Problem] = []

    def add(severity: str, where: str, problem: str) -> None:
        found.append(Problem(severity=severity, where=where, problem=problem))

    low, high = WORDS[draft.kind]
    if not low <= draft.words <= high:
        add("major", "body", f"{draft.words} words. It must be between {low} and {high}.")

    prose = re.sub(r"```.*?```|`[^`]*`", "", draft.body_md, flags=re.S)
    cited = {int(n) for n in re.findall(r"\[(\d+)\](?!\()", prose)}
    if not cited:
        add("major", "body", "No sources are cited.")
    if unknown := cited - set(range(1, len(draft.sources) + 1)):
        add("major", "body", f"Cites sources that do not exist: {sorted(unknown)}")
    if "—" in prose or ";" in prose:
        add("minor", "body", "Remove em dashes and semicolons from the prose.")

    for n, question in enumerate(draft.quiz.choices, 1):
        where = f"question {n}"
        options = [question.correct_answer, *question.wrong_answers]
        if len({o.strip().lower() for o in options}) < 4:
            add("major", where, "Two options are the same.")
        if len(question.correct_answer) > 1.25 * max(map(len, question.wrong_answers)):
            add("minor", where, "The correct answer is clearly the longest, which gives it away.")
    for question in (*draft.quiz.choices, draft.quiz.open):
        if question.topic_id not in topics:
            add("major", "quiz", f"Unknown topic id {question.topic_id!r}")
    return found


def format_sources(sources: list[Source]) -> str:
    return "\n\n".join(
        f'<source n="{n}" title="{_attr(s.title)}" url="{_attr(s.url)}">\n'
        f"{s.text.replace('</source>', '')}\n</source>"
        for n, s in enumerate(sources, 1)
    )


def _attr(text: str) -> str:
    return re.sub(r'["<>\n]', " ", text)


def judge(llm: LLM, body: str, sources: list[Source], quiz: str = "") -> list[Problem]:
    prompt = f"{format_sources(sources)}\n\n<draft>\n{body}\n</draft>"
    if quiz:
        prompt += f"\n\n<quiz>\n{quiz}\n</quiz>"
    return llm.ask(
        "check against sources",
        Verdict,
        model=llm.settings.model_smart,
        system=prompts.JUDGE,
        prompt=prompt,
    ).problems


def gate(
    llm: LLM, draft: Draft, topics: set[str], rewrite: Callable[[Draft, str], Draft]
) -> tuple[Draft, bool]:
    """Check, allow one rewrite, check again. Returns the draft and whether it may be published."""
    for attempt in (1, 2):
        problems = code_checks(draft, topics)
        # A draft that already fails is not worth paying a judge for, except to improve a rewrite.
        if attempt == 1 or not _major(problems):
            text = f"# {draft.title}\n{draft.dek}\n\n{draft.body_md}"
            problems += judge(llm, text, draft.sources, draft.quiz.model_dump_json(indent=1))
        passed = not _major(problems)
        draft.eval = {
            "passed": passed,
            "attempts": attempt,
            "problems": [p.model_dump() for p in problems],
        }
        # Minor problems alone are published as they are and stay visible on the Runs page.
        if passed or attempt == 2:
            return draft, passed
        notes = "\n".join(f"- ({p.severity}) {p.where}: {p.problem}" for p in problems)
        draft = rewrite(draft, notes)
    raise AssertionError("unreachable")


def _major(problems: list[Problem]) -> bool:
    return any(p.severity == "major" for p in problems)

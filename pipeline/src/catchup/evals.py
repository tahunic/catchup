"""Tests the graders themselves against hand-labelled cases. Costs a few cents per run."""

import yaml

from . import news, prompts
from .config import ROOT
from .llm import LLM
from .models import Source
from .review import judge

CASES = ROOT / "pipeline" / "evals"
PASS_MARK = 0.9


def run(llm: LLM, topic_ids: list[str]) -> bool:
    return all([_judge(llm), _triage(llm, topic_ids)])


def _judge(llm: LLM) -> bool:
    """Does the judge catch bad drafts, and does it leave good ones alone?"""
    right, cases = 0, yaml.safe_load((CASES / "judge.yaml").read_text())
    print("Judge")
    for case in cases:
        source = Source("Source", "https://example.com", case["source"])
        problems = judge(llm, case["draft"], [source])
        rejected = any(p.severity == "major" for p in problems)
        ok = rejected == (case["expect"] == "reject")
        right += ok
        print(f"  {'ok  ' if ok else 'MISS'} {case['name']} (expected {case['expect']})")
    return _report(right, len(cases))


def _triage(llm: LLM, topic_ids: list[str]) -> bool:
    cases = yaml.safe_load((CASES / "triage.yaml").read_text())
    listing = "\n".join(f"{n}. {case['title']}" for n, case in enumerate(cases, 1))
    ratings = llm.ask(
        "triage eval",
        news.Ratings,
        model=llm.settings.model_fast,
        system=prompts.TRIAGE,
        prompt=f"Topics: {', '.join(topic_ids)}\n\nItems:\n{listing}",
    )
    scores = {r.id: r.score for r in ratings.items}
    print("Triage")
    right = 0
    for n, case in enumerate(cases, 1):
        kept = scores.get(n, 0) >= news.MIN_SCORE
        ok = kept == (case["expect"] == "keep")
        right += ok
        print(f"  {'ok  ' if ok else 'MISS'} {scores.get(n)}: {case['title']}")
    return _report(right, len(cases))


def _report(right: int, total: int) -> bool:
    passed = right / total >= PASS_MARK
    print(f"  {right}/{total} correct, {'pass' if passed else 'FAIL'}\n")
    return passed

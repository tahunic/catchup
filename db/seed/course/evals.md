---
slug: course-evals
title: "Evals: tests for output that changes"
dek: How to build a small eval set from real failures and use it to change prompts and models with confidence.
topic: evals
sources:
  - {title: "Your AI Product Needs Evals (Hamel Husain)", url: "https://hamel.dev/blog/posts/evals/"}
  - {title: "Demystifying evals for AI agents (Anthropic)", url: "https://www.anthropic.com/engineering/demystifying-evals-for-ai-agents"}
  - {title: "Create strong empirical evaluations (Claude Docs)", url: "https://platform.claude.com/docs/en/test-and-evaluate/develop-tests"}
questions:
  - topic: evals
    prompt: Where should the first cases in an eval set come from?
    options:
      - Questions the model answers well in a demo
      - A public benchmark from a research paper
      - Real inputs, especially ones that failed
      - Examples the model generates for itself
    correct: 2
    explanation: Real inputs show what users actually send. Failures show what the system actually gets wrong, which is what the eval must catch.
  - topic: evals
    prompt: You changed a prompt and five examples look better. Why is that not enough to ship?
    options:
      - The change may have broken cases you did not look at
      - Prompts must be approved by the model provider
      - Five examples always cost too much to run
      - Better answers are usually longer and slower
    correct: 0
    explanation: Prompt changes have side effects. An eval set runs every case each time, so regressions show up before users see them.
  - topic: evals
    prompt: Which check should you prefer when it fits the task?
    options:
      - A model grading each answer from 1 to 10
      - A person reading every output after each change
      - A vote between three different models
      - A code assertion, such as valid JSON or the right label
    correct: 3
    explanation: Code checks are fast, free and never disagree with themselves. Use model or human grading for qualities code cannot check.
  - topic: evals
    prompt: An agent sometimes passes a task and sometimes fails it with the same input. What should the eval do?
    options:
      - Run the case once and keep the first result
      - Run it several times and track the pass rate
      - Remove the case because it is unreliable
      - Lower the temperature until it always passes
    correct: 1
    explanation: Output varies between runs. A pass rate over several runs tells you more than one lucky or unlucky result.
  - topic: evals
    kind: open
    prompt: You are asked to add evals to an existing LLM feature that has none. Describe your first week.
    model_answer: I would start by reading real logs and collecting about 30 to 50 inputs, especially ones where the output was wrong, and write down what good output looks like for each. Then I would add the cheapest checks first, such as code assertions for format and required content, and a model grader only where needed. I would run the set on every prompt or model change and add every new bug report as a case.
    explanation: A good answer starts from real data and failures, prefers code checks, runs the set on every change and keeps adding cases.
---
You fix a prompt so the support bot stops being rude. It works on the three examples you tried. A week later someone notices it now refuses to answer refund questions. Nothing caught it, because nothing was checking. Evals are the tests that would have.

## What an eval is

An eval is a set of inputs with a way to judge each output. Run it, get a score. Change the prompt or model, run it again, compare. It is a test suite for software whose output varies.

Without evals, every change is a guess judged by a few hand-picked examples. Hamel Husain argues that teams that succeed with AI products are the ones that look at data and measure systematically. [1]

## Start from real failures

The best eval cases are not invented. They come from:

- **Logs.** Real inputs, including the strange ones.
- **Bug reports.** Every reported failure becomes a case.
- **Edge cases you know about.** Empty input, another language, a very long document.

Start small. Thirty to fifty good cases teach you more than a thousand generated ones. Write down what a good output must contain for each.

## Pick the cheapest grader that works

There are three kinds of grader, in order of preference. [2]

1. **Code.** Valid JSON, the right label, a required field, a number within range, a citation that exists. Fast, free and consistent.
2. **Model.** Another model grades qualities like tone or faithfulness to a source. Flexible, but it needs its own checking. The next lesson covers it.
3. **Human.** The most accurate and the slowest. Use it to build labels and to check the other graders.

```python
import json

CASES = [
    {"input": "Where is my refund for order A-1043?", "label": "billing"},
    {"input": "The app crashes when I upload a photo", "label": "bug"},
    {"input": "¿Puedo cambiar mi correo?", "label": "account"},
]

def run_eval(classify) -> float:
    passed = 0
    for case in CASES:
        output = classify(case["input"])
        try:
            ok = json.loads(output)["category"] == case["label"]
        except (ValueError, KeyError):
            ok = False
        passed += ok
        if not ok:
            print("FAIL", case["input"], "->", output[:80])
    return passed / len(CASES)
```

## Agents need more than one run

Agents take different paths on different runs. One pass or one fail says little. Run each case several times and look at the pass rate. Anthropic's guide on agent evals also suggests grading the outcome, such as whether the tests pass or the record was updated, rather than the exact steps the agent took. [2]

## Make it a habit

- Run the eval on every prompt, model or retrieval change.
- Add a case for every bug you fix.
- Track scores over time, so slow decline is visible.
- Read failing outputs, not just the score. The score tells you something broke. The outputs tell you what.

Anthropic's docs make the same point about defining success first. Decide what good looks like and how to measure it before you tune the prompt. [3]

## Common mistakes

- **Vibe checks.** Trying five inputs by hand is not an eval.
- **Only happy paths.** The cases that matter are the ones that fail.
- **Model grading everything.** Code checks are cheaper and more reliable where they fit.
- **A score nobody reads.** If failures are not inspected and fixed, the eval is decoration.

## This app's own eval

The pipeline here has a quality gate. Code checks for word count, citations and quiz format run first, then a second model compares the draft with its sources. Look at `review.py` to see the pattern in practice.

## Try this

Pick one LLM feature you work on. Collect 20 real inputs from logs, including three failures. Write one code check that applies to all of them and run it. Read every failure it shows.

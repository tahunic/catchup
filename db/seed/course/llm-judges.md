---
slug: course-llm-judges
title: "Model-graded evals you can trust"
dek: How to use a model as a grader, which biases to expect, and how to check it against people.
topic: llm-judges
sources:
  - {title: "Judging LLM-as-a-Judge with MT-Bench and Chatbot Arena (arXiv)", url: "https://arxiv.org/abs/2306.05685"}
  - {title: "Using LLM-as-a-Judge for evaluation (Hamel Husain)", url: "https://hamel.dev/blog/posts/llm-judge/"}
  - {title: "Demystifying evals for AI agents (Anthropic)", url: "https://www.anthropic.com/engineering/demystifying-evals-for-ai-agents"}
questions:
  - topic: llm-judges
    prompt: When is a model grader the right choice?
    options:
      - When the output must be valid JSON
      - When a quality like tone cannot be checked in code
      - When the answer must match an exact label
      - When you need a check that costs nothing to run
    correct: 1
    explanation: Use code checks wherever possible. A model grader fills the gap for qualities that need judgment.
  - topic: llm-judges
    prompt: A judge compares two answers and prefers whichever is shown first. What should you do?
    options:
      - Run both orders and count only consistent wins
      - Always show the better answer first
      - Ask the judge to ignore the order
      - Use a judge model from a different provider
    correct: 0
    explanation: Position bias is common. Swapping the order and accepting only consistent verdicts removes most of it.
  - topic: llm-judges
    prompt: Why is a pass or fail verdict with a short critique often better than a score from 1 to 10?
    options:
      - Models cannot produce numbers reliably
      - Scores take more tokens to generate
      - A score from 1 to 10 cannot be stored in a database
      - Fine-grained scores drift and are hard to act on
    correct: 3
    explanation: Judges are inconsistent between nearby scores. A clear verdict with a reason is easier to check against people and to act on.
  - topic: llm-judges
    prompt: How do you know whether to trust a model grader?
    options:
      - Use the largest model available as the judge
      - Ask the judge how confident it is
      - Compare its verdicts with human labels on the same cases
      - Run it once and check that the score looks reasonable
    correct: 2
    explanation: Agreement with careful human labels is the evidence. Check it before relying on the judge and again when you change it.
  - topic: llm-judges
    kind: open
    prompt: Describe how you would build and validate a model grader that checks whether support answers are faithful to the help center.
    model_answer: I would write a judge prompt that gets the answer and the help center passages, asks whether every claim is supported, and returns pass or fail with the unsupported claims listed. I would label about 50 real answers by hand first, then compare the judge's verdicts with mine and read the disagreements to fix the prompt. Once agreement is high, I would use it in the eval and recheck it on new labels from time to time.
    explanation: A good answer gives the judge the evidence and a narrow question, uses a clear verdict, and measures agreement with human labels before trusting it.
---
Your eval set has 200 cases. Code can check the format, but not whether each answer is faithful to its sources or polite enough. Reading 200 answers after every change is not realistic. So you ask a model to grade them. Now you have a new question: can you trust the grader?

## Why model graders work

Strong models agree with human preferences surprisingly often. The MT-Bench study found that a strong model's judgments matched human experts about as well as humans matched each other. [1] That makes model grading a practical way to scale evaluation for qualities like helpfulness, tone and faithfulness.

It also found clear biases. [1]

- **Position bias.** Favouring the first or second answer in a comparison.
- **Verbosity bias.** Favouring longer answers.
- **Self-preference.** Favouring answers in its own style.

## Design the judge narrowly

A judge works best with one clear question and the evidence to answer it.

- **One criterion per judge.** "Is every claim supported by the passages?" is better than "Rate the quality."
- **Give it the evidence.** Sources, the reference answer or the rules, not just the output.
- **Pass or fail with a reason.** Scores from 1 to 10 drift. Hamel Husain recommends binary verdicts with a written critique, which are easier to align with people and to act on. [2]
- **Ask for the reason first.** Let it explain, then decide.

```python
from pydantic import BaseModel
from typing import Literal

class Verdict(BaseModel):
    unsupported_claims: list[str]
    critique: str
    verdict: Literal["pass", "fail"]

JUDGE = """You check a support answer against help center passages.
List each claim in the answer that the passages do not support.
Then give a short critique. Verdict is "fail" if any claim is unsupported."""

def judge(answer: str, passages: str) -> Verdict:
    prompt = f"<passages>\n{passages}\n</passages>\n<answer>\n{answer}\n</answer>"
    return ask_structured(JUDGE_MODEL, JUDGE, prompt, Verdict)
```

For comparisons between two answers, run each pair twice in both orders. Count a win only if the judge agrees with itself.

## Check the judge against people

A judge is a model in production. It needs its own eval.

1. Label 50 to 100 real outputs yourself, with pass or fail and a reason.
2. Run the judge on the same outputs.
3. Measure agreement, and read every disagreement.
4. Fix the judge prompt, or your labels, and repeat.

Anthropic's guide on agent evals makes the same point. Model graders need to be calibrated against human judgment, and the calibration should be revisited when things change. [3]

## Use it in the loop

- Run cheap code checks first and the judge only on what passes them. This app's quality gate does exactly that.
- Keep the judge's critiques. They show why something failed and help writers or prompts improve.
- Recheck agreement when you change the judge's model or prompt.

## Common mistakes

- **Trusting an unchecked judge.** You are measuring with a ruler nobody has checked.
- **Vague criteria.** "Is this good?" produces noise.
- **One judge for everything.** Split separate qualities into separate checks.
- **Ignoring cost.** A judge on every case doubles the model calls. Use code where you can.

## Try this

Take ten outputs from a feature you know. Mark each pass or fail yourself. Write a one-criterion judge prompt and run it on the same ten. Count the disagreements and read why the judge decided differently.

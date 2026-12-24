---
slug: course-model-choice
title: "Choosing a model for the job"
dek: How to match small, large and reasoning models to a task, and how to defend the choice.
topic: model-choice
sources:
  - {title: "Choosing a model (Claude Docs)", url: "https://platform.claude.com/docs/en/about-claude/models/choosing-a-model"}
  - {title: "Model comparisons and benchmarks (Artificial Analysis)", url: "https://artificialanalysis.ai/"}
  - {title: "FrugalGPT: How to Use Large Language Models While Reducing Cost and Improving Performance (arXiv)", url: "https://arxiv.org/abs/2305.05176"}
questions:
  - topic: model-choice
    prompt: You need to tag 200,000 product reviews as positive, negative or mixed. Where should you start?
    options:
      - The largest model, because accuracy matters most
      - A small, fast model, checked against a labelled sample
      - A reasoning model, so it can think about each review
      - Several models voting on every single review
    correct: 1
    explanation: Simple classification at volume suits a small model. A labelled sample tells you whether it is good enough before you scale up.
  - topic: model-choice
    prompt: A public leaderboard ranks model X first. Why is that not enough to choose it?
    options:
      - Leaderboards measure tasks that may not resemble yours
      - Leaderboards only include models from one provider
      - The first model on a leaderboard is usually the cheapest
      - Leaderboards are updated only once a year
    correct: 0
    explanation: Benchmarks measure general skills. Your own examples are the only reliable test for your task, cost and latency.
  - topic: model-choice
    prompt: When is a reasoning model, one that thinks before answering, worth its extra cost and delay?
    options:
      - For short chat replies where speed matters most
      - For extracting names and dates from clean forms
      - For multi-step problems such as planning or debugging
      - For any task that runs more than once a day
    correct: 2
    explanation: Extra thinking helps on problems with several dependent steps. For simple lookups it adds delay and cost without better answers.
  - topic: model-choice
    prompt: What is the main benefit of routing easy requests to a small model and hard ones to a large model?
    options:
      - It removes the need to test the large model
      - It makes every answer more accurate than either model alone
      - It lets you skip logging which model answered
      - It cuts cost while keeping quality where it matters
    correct: 3
    explanation: Most traffic is often easy. Routing spends the expensive model only on the requests that need it.
  - topic: model-choice
    kind: open
    prompt: An interviewer asks why you chose a particular model for a feature. Outline a good answer.
    model_answer: I started from the task's needs, which were accuracy on our own examples, a latency target and a cost per request. I tested a small and a larger model on about fifty labelled cases. The small one met the quality bar at a fraction of the cost, so I chose it and kept the eval, so I can test newer models when they come out.
    explanation: A good answer names the criteria, shows a test on real examples and explains the trade-off, not just "it was the best one".
---
Someone on your team asks which model to use. "The best one" sounds safe, but the best model on a leaderboard can be ten times the price and three times slower than you need. Model choice is a normal engineering trade-off, and interviewers expect you to treat it like one.

## The three dimensions

Every choice trades between quality, speed and cost. Providers offer tiers for exactly this reason. Small models are fast and cheap, large models handle harder tasks, and the middle is often the default. [1]

Two more questions narrow it down.

- **Does the task need reasoning?** Some models can think before answering. That helps with planning, debugging and multi-step math. It adds delay and output tokens, and it does nothing for simple extraction.
- **What does the input look like?** Long documents, images or many languages can rule models in or out.

## Start from the task, not the model

A useful default order:

1. Write down what good output looks like, with 30 to 100 real examples.
2. Try the cheapest model that might work.
3. Measure quality, latency and cost per request on your examples.
4. Move up a tier only where quality falls short.

Public benchmarks and comparison sites help you build a shortlist. They show general skill, price and speed across many models. [2] They do not tell you how a model handles your support tickets or your codebase. Your own examples do.

## Mixing models

You do not have to pick one model for everything. Common patterns:

- **Routing.** A cheap model or simple rule sends easy requests to a small model and hard ones to a large one.
- **Cascades.** Try a small model first and escalate when its answer fails a check. The FrugalGPT paper showed that cascades can match a strong model's quality at much lower cost. [3]
- **Split roles.** A small model filters or classifies, a large one writes. This app does that. Haiku scores news items and Sonnet writes the brief.

```python
def answer(question: str) -> str:
    draft = ask(SMALL_MODEL, question)
    if passes_checks(draft):
        return draft
    return ask(LARGE_MODEL, question)  # only the hard cases pay more
```

## Choices age quickly

New models arrive every few months, and prices fall. Keep your evaluation examples and the script that runs them. Then testing a new model is a short job, not a project. Keep the model name in configuration, not scattered through code, so switching is a one-line change.

## Common mistakes

- **Defaulting to the largest model.** You pay for capability the task does not use.
- **Choosing by vibe.** Five manual tries are not a test. Use labelled examples.
- **Ignoring latency.** A chat feature that takes eight seconds feels broken, even if the answer is great.
- **Forgetting open models.** Where privacy or volume rules, a self-hosted model may fit better. That has its own lesson.

## Try this

Pick one prompt you use at work. Run it on a small and a large model with ten real inputs. Note the quality, latency and token cost of each. Decide which you would ship and write down why in two sentences.

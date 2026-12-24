---
slug: course-llm-ops
title: "Shipping LLM features to production"
dek: Versioned prompts, careful rollouts, retries, fallbacks and what to do when the provider is down.
topic: llm-ops
sources:
  - {title: "API errors (Claude Docs)", url: "https://platform.claude.com/docs/en/api/errors"}
  - {title: "Timeouts, retries and backoff with jitter (Amazon Builders' Library)", url: "https://aws.amazon.com/builders-library/timeouts-retries-and-backoff-with-jitter/"}
  - {title: "Feature Toggles (Martin Fowler)", url: "https://martinfowler.com/articles/feature-toggles.html"}
questions:
  - topic: llm-ops
    prompt: The model API returns an overloaded error. What should your code do?
    options:
      - Retry right away in a tight loop until it works
      - Show the raw error to the user
      - Retry a few times with growing, randomized waits
      - Switch the whole app to a different provider
    correct: 2
    explanation: Overload is usually temporary. Backoff with jitter gives the service room to recover without a flood of synchronized retries.
  - topic: llm-ops
    prompt: Why keep prompts versioned in the repository rather than editing them in a dashboard?
    options:
      - A prompt change needs review, tests and rollback like code
      - Models only accept prompts that come from files
      - Dashboards cannot store prompts longer than a page
      - It makes each request cheaper
    correct: 0
    explanation: Prompts change behaviour as much as code does. Versioning ties each output to a known prompt and lets you roll back.
  - topic: llm-ops
    prompt: You have a new prompt that scores better on the eval. What is a safe way to release it?
    options:
      - Replace the old prompt for everyone at once
      - Release it on Friday evening when traffic is low
      - Ask users to report any problems they notice
      - Roll it out to a small share of traffic behind a flag
    correct: 3
    explanation: Evals miss things. A gradual rollout with monitoring limits the damage and lets you compare real results before going wider.
  - topic: llm-ops
    prompt: What is a good fallback when the main model is unavailable for several minutes?
    options:
      - Return an empty response so nothing breaks
      - A tested backup model, or a message that it is paused
      - Keep the user waiting until the main model is back
      - Retry forever in the background
    correct: 1
    explanation: Users need a working path or an honest message. A backup only helps if it was tested with your prompts.
  - topic: llm-ops
    kind: open
    prompt: Your LLM feature is about to go live for all users. List what you would have in place and why.
    model_answer: Prompts and model names in version control with an eval that runs on every change. Timeouts on every call and retries with backoff for overload and rate limit errors. A feature flag so I can roll out gradually and turn it off quickly. Tracing with cost per call, alerts on error rate and spend, and a fallback or a clear message if the provider is down.
    explanation: A good answer covers versioning and evals, timeouts and retries, gradual rollout, monitoring and cost alerts, and a plan for outages.
---
The demo works. Now it has to work at 2 a.m., when the provider is overloaded, a prompt change went out an hour ago and costs are spiking. This is where your existing engineering experience counts most. Most of it applies directly, with a few LLM-specific twists.

## Prompts are code

A prompt change can change behaviour as much as a code change. Treat it the same way.

- **Keep prompts in the repository,** next to the code that uses them.
- **Review changes** in pull requests.
- **Run the eval** on every prompt or model change, ideally in CI.
- **Record the version** with each output, so you know which prompt produced what.

Keep model names in configuration. Providers retire old models on a schedule, and switching should be a one-line change followed by an eval run.

## Handling errors

Model APIs fail in predictable ways. The provider's docs list the error types: rate limits, overload, server errors, invalid requests. [1] Each needs a different response.

- **Rate limit and overload.** Retry with exponential backoff and jitter. [2]
- **Server errors and timeouts.** Retry a small number of times.
- **Invalid requests.** Do not retry. Fix the request.

```python
import random, time
import anthropic

RETRYABLE = (anthropic.RateLimitError, anthropic.InternalServerError,
             anthropic.APIConnectionError, anthropic.APITimeoutError)

def call_with_retries(request: dict, attempts: int = 4):
    for attempt in range(attempts):
        try:
            return client.messages.create(**request, timeout=60)
        except RETRYABLE:
            if attempt == attempts - 1:
                raise
            time.sleep(min(30, 2 ** attempt) * random.uniform(0.5, 1.5))
```

Official SDKs already retry some errors. Know what yours does so you do not retry twice.

Set a timeout on every call. A long generation that hangs holds a worker and a user.

## Rollouts

Evals catch a lot but not everything. Release changes gradually.

- **Feature flags.** Put new prompts and models behind a flag. Roll out to a small share of traffic, compare, then widen. Turn it off in seconds if something goes wrong. [3]
- **Shadow runs.** Run the new version on real inputs without showing users, and compare the outputs offline.
- **Watch real signals.** Error rates, user feedback, retries, edits to generated text.

## Outages and fallbacks

Providers have incidents. Decide in advance what happens.

- **A backup model,** from another tier or provider, tested with your prompts. An untested fallback may be worse than none.
- **Graceful degradation.** Hide the feature, queue the work for later, or tell the user honestly.
- **Never fail silently.** An empty answer that looks like a real one is the worst outcome.

## Cost and abuse

- **Budgets and alerts.** Alert on daily spend. Put hard limits in code. This app stops calling models when its monthly budget is spent.
- **Per-user limits.** One user or script should not be able to run up your bill.
- **Track cost per feature.** Tracing with cost per call makes this possible.

## Common mistakes

- **Prompts edited live in a dashboard with no history.** Nobody knows what changed.
- **No timeouts.** One stuck call can block a worker for minutes.
- **Retrying invalid requests.** You pay for the same failure again.
- **Big-bang releases.** Every user meets the regression at once.

## Try this

Find one model call in your code. Check that it has a timeout, retries only retryable errors, logs the prompt version and has a plan for when the provider is down. Fix the first gap you find.

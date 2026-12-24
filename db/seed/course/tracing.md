---
slug: course-tracing
title: "Tracing and observability for LLM apps"
dek: How to record each step of a run so you can see what happened, what it cost and why it failed.
topic: tracing
sources:
  - {title: "Semantic conventions for generative AI systems (OpenTelemetry)", url: "https://opentelemetry.io/docs/specs/semconv/gen-ai/"}
  - {title: "Observability overview (Langfuse docs)", url: "https://langfuse.com/docs/observability/overview"}
  - {title: "How we built our multi-agent research system (Anthropic)", url: "https://www.anthropic.com/engineering/multi-agent-research-system"}
questions:
  - topic: tracing
    prompt: A user reports a wrong answer from your agent yesterday. What do you need to explain it?
    options:
      - The final answer and the user's rating
      - The average latency of yesterday's requests
      - A trace of every model and tool call with its data
      - The total number of tokens used yesterday
    correct: 2
    explanation: Only the full sequence of steps shows where the run went wrong, such as a bad search result or a misread tool output.
  - topic: tracing
    prompt: What is a span in a trace?
    options:
      - One step, such as a model call, with its timing and data
      - A full conversation between a user and the app
      - The time between two deployments of the app
      - A group of users who see the same prompt version
    correct: 0
    explanation: A trace is made of spans. Each span records one unit of work, with its inputs, outputs, duration and cost.
  - topic: tracing
    prompt: Why record token counts and cost on every model call?
    options:
      - Providers require it before they send an invoice
      - It makes the model answer faster
      - It is needed to cache prompts
      - It shows which steps and features drive the bill
    correct: 3
    explanation: Per-call cost lets you find the expensive step, such as a growing agent context, instead of guessing from a monthly invoice.
  - topic: tracing
    prompt: Traces include prompts and outputs. What must you be careful about?
    options:
      - Traces make every request noticeably slower
      - They can hold personal data and need access rules
      - Traces cannot store text longer than one line
      - Each provider allows only one trace per day
    correct: 1
    explanation: Prompts often contain user data. Restrict who can see traces, mask sensitive fields and set a retention period.
  - topic: tracing
    kind: open
    prompt: You are adding tracing to an agent that searches the web and writes reports. What would you record for each run and why?
    model_answer: I would record one trace per run with a span for each model call and each tool call. Each span would have the input, the output, the model, token counts, cost, duration and any error. I would also record the final result and whether it passed review. That lets me see where a bad report went wrong, which step is slow or expensive, and compare runs after a prompt change.
    explanation: A good answer records each step with inputs, outputs, timing, tokens, cost and errors, and connects that to debugging and cost control.
---
A normal web request fails with a stack trace that points to a line. An agent fails differently. It returns a confident, wrong report after 14 model calls and 9 tool calls. Which step went wrong? Without a trace, you can only guess.

## What a trace is

A trace records one run of your system as a tree of steps. Each step is a span: a model call, a tool call, a retrieval, a check. A span stores:

- **Input and output.** The exact prompt and response, or the tool arguments and result.
- **Model and settings.** Which model, temperature, max tokens.
- **Usage.** Input and output tokens, and the cost.
- **Timing.** Start, duration, time to first token.
- **Errors.** What failed and how.

With that, a bad answer becomes a story you can read. The search returned an outdated page at step 4, and everything after built on it.

## Why it matters more for LLM apps

- **Nondeterminism.** You cannot always reproduce a failure by running it again.
- **Long chains.** Agents take many steps, and an early mistake shows up late.
- **Cost.** Token use varies per run. Traces show which step and which feature drive the bill.
- **Evals.** Real traces are where good eval cases come from.

Anthropic described tracing as essential for debugging their multi-agent system. Agents made dynamic decisions that were hard to understand without seeing the steps. [3]

## Doing it

You can build simple tracing yourself. This app does. Every model and tool call goes through one wrapper that writes a row with the step name, model, tokens, cost, duration, input, output and error. The Runs page shows them.

```python
import time
from contextlib import contextmanager

@contextmanager
def span(run_id: int, step: str, input_text: str):
    record = {"run_id": run_id, "step": step, "input": input_text}
    start = time.monotonic()
    try:
        yield record  # the caller sets output, model and tokens
    except Exception as error:
        record["error"] = repr(error)
        raise
    finally:
        record["duration_ms"] = int((time.monotonic() - start) * 1000)
        save_span(record)
```

For larger systems, use a standard. OpenTelemetry defines semantic conventions for generative AI. These are agreed attribute names for model calls, token usage and agent operations, so any compatible backend can read your traces. [1] Tools such as Langfuse add LLM-specific views on top, including prompt versions, costs, user feedback and evals linked to traces. [2]

## Watch the data

Traces contain prompts, and prompts contain user data. Treat traces like production logs with extra care.

- Restrict who can read them.
- Mask secrets and personal data where you can.
- Set a retention period and delete old traces.

## What to look at

- **Failed and rejected runs.** Read the steps. Most bugs are visible in a minute.
- **Slowest and most expensive runs.** Often one step, like a growing context, explains it.
- **Changes over time.** Cost and latency per run after each prompt or model change.

## Common mistakes

- **Logging only the final answer.** You see that it failed, not why.
- **Tracing added after the first incident.** Add it before you ship.
- **No cost per call.** The monthly bill tells you nothing about which feature to fix.
- **Traces nobody opens.** Make reading a few traces a weekly habit.

## Try this

Wrap the model calls in one feature with a span like the one above, even if it only writes to a local file. Run it ten times and find the slowest and most expensive step.

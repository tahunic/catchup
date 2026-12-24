---
slug: course-cost-latency
title: "Cost, speed and caching"
dek: Four techniques that make an LLM feature cheaper and faster without making it worse.
topic: cost-latency
sources:
  - {title: "Prompt caching (Claude Docs)", url: "https://platform.claude.com/docs/en/build-with-claude/prompt-caching"}
  - {title: "Batch processing (Claude Docs)", url: "https://platform.claude.com/docs/en/build-with-claude/batch-processing"}
  - {title: "Streaming messages (Claude Docs)", url: "https://platform.claude.com/docs/en/build-with-claude/streaming"}
questions:
  - topic: cost-latency
    prompt: Every request sends the same 20-page policy document followed by a different question. What helps cost most?
    options:
      - Prompt caching on the document, which stays the same each time
      - Moving the document after the question in every request
      - Raising max_tokens so fewer requests are needed
      - Streaming the response so the user sees it sooner
    correct: 0
    explanation: Caching reuses the processed prefix. Repeated input is billed at a fraction of the normal price and the response starts sooner.
  - topic: cost-latency
    prompt: Why must the cached part of a prompt come first?
    options:
      - Providers only allow caching of system prompts
      - The cache matches the beginning of the prompt exactly
      - Cached text is ignored if it appears after the question
      - The model reads cached text faster when it is first
    correct: 1
    explanation: A cache hit needs an identical prefix. Put stable content first and the parts that change at the end.
  - topic: cost-latency
    prompt: You need to summarize 50,000 documents by tomorrow morning. Which option fits best?
    options:
      - Streaming each summary to keep the connection open
      - A reasoning model so each summary is as good as possible
      - The batch API, which costs less and returns results later
      - Parallel requests at the highest rate the API allows
    correct: 2
    explanation: Batch processing trades speed for price. When nobody is waiting for each answer, it is usually the cheapest option.
  - topic: cost-latency
    prompt: What does streaming improve?
    options:
      - The total cost of a long response
      - The quality of the generated text
      - The number of tokens the model produces
      - How soon the user sees the first words
    correct: 3
    explanation: Streaming sends tokens as they are generated. The total time and cost stay the same, but the wait feels much shorter.
  - topic: cost-latency
    kind: open
    prompt: A chat feature costs too much and users say it feels slow. Name two changes you would try and what each fixes.
    model_answer: I would cache the long system prompt and the tool definitions, which are the same on every call, to cut input cost and time to first token. I would stream the reply so users see text right away. If many questions are simple, I would also route them to a smaller model.
    explanation: A good answer links each technique to what it fixes, such as caching for repeated input, streaming for perceived speed, and routing for cost.
---
Your prototype works and the demo went well. Then someone multiplies the cost per request by the expected traffic, and the feature is in trouble. Most LLM features can be made several times cheaper with a few standard techniques.

## Know where the money goes

Before optimizing, log input and output tokens for every call. Usually one of three things dominates:

- A long, repeated prefix, such as a system prompt, tool definitions or a document.
- A growing conversation that is resent in full each turn.
- Long outputs, which cost more per token than input.

Each has its own fix.

## Prompt caching

If many requests start with the same text, the provider can store the processed version of that prefix and reuse it. Cached input is billed at a fraction of the normal price, and the response starts sooner because less work is repeated. [1]

The cache matches the start of the prompt exactly. So order matters. Put stable content first: system prompt, tool definitions, long documents. Put the parts that change, such as the user's question, at the end. One changed character early in the prompt means a cache miss.

```python
reply = client.messages.create(
    model=MODEL,
    max_tokens=800,
    system=[
        {"type": "text", "text": POLICY_DOCUMENT,
         "cache_control": {"type": "ephemeral"}},
    ],
    messages=[{"role": "user", "content": question}],
)
u = reply.usage
print(u.cache_read_input_tokens, u.input_tokens)
```

Cache entries expire after a few minutes without use, so caching pays off when the same prefix is used often.

## Batching

Many jobs have nobody waiting: nightly summaries, backfills, evaluation runs. Batch APIs accept a large set of requests and return results within hours, at a lower price than normal calls. [2] If a person is not waiting for each answer, check whether a batch would do.

## Streaming

Streaming does not save money. It sends tokens as they are generated, so the user sees the first words in under a second instead of waiting for the full answer. [3] For anything interactive, it is the cheapest improvement to how fast the product feels.

## Routing to smaller models

Many requests are easy. A small model can classify, extract or answer simple questions at a fraction of the price. Route the easy ones there and keep the large model for hard ones. The model choice lesson covers how to test that safely.

## Other levers

- **Shorter outputs.** Ask for the length you need. Set `max_tokens` to match.
- **Trim history.** Summarize old turns instead of resending them all.
- **Smaller tool results.** Return summaries, not raw data.
- **Budgets.** Put a hard monthly limit in code. This app refuses new calls once its budget is spent.

## Common mistakes

- **Optimizing blind.** Measure tokens per request first.
- **Breaking the cache.** A timestamp or user name at the top of the system prompt changes the prefix on every call.
- **Streaming as a cost fix.** It changes perceived speed, not the bill.
- **Cheaper model without an eval.** Savings mean little if quality falls and nobody notices.

## Try this

Find a call in your code with a long, stable system prompt. Add cache control, run it twice within a minute, and compare `cache_read_input_tokens` and response time on the second call.

---
slug: course-llm-basics
title: "How an LLM API call works"
dek: What goes into a request, what comes back, what it costs, and why the same prompt can answer differently.
topic: llm-basics
sources:
  - {title: "Glossary (Claude Docs)", url: "https://platform.claude.com/docs/en/about-claude/glossary"}
  - {title: "Context windows (Claude Docs)", url: "https://platform.claude.com/docs/en/build-with-claude/context-windows"}
  - {title: "Generation strategies (Hugging Face Transformers)", url: "https://huggingface.co/docs/transformers/generation_strategies"}
questions:
  - topic: llm-basics
    prompt: Your chatbot forgets what the user said ten messages ago. What is the most likely cause?
    options:
      - The model has no memory of earlier requests unless your code sends them again
      - The model deletes old messages after a fixed number of minutes
      - The provider caches only the first message of each conversation
      - Temperature was set too high, so the model ignored the history
    correct: 0
    explanation: Each API call is stateless. The conversation exists only because your code resends it, and some code trims old turns to save tokens.
  - topic: llm-basics
    prompt: Why does a long conversation get more expensive with every turn?
    options:
      - Providers charge a fixed fee per message that grows over time
      - Output tokens cost more once the conversation passes ten turns
      - The whole history is sent as input tokens on every request
      - The model has to be loaded again for each new message
    correct: 2
    explanation: You pay for input tokens on every call, and the input includes the full history you resend.
  - topic: llm-basics
    prompt: You need the same answer for the same input in a classification task. What helps most?
    options:
      - A longer system prompt with more examples of good writing
      - A low temperature and a fixed set of allowed labels
      - A higher max_tokens value so the answer is never cut off
      - Sending the request twice and keeping the longer answer
    correct: 1
    explanation: Low temperature makes the model pick likely tokens, and fixed labels remove free wording. Neither guarantees identical output, but together they cut most variation.
  - topic: llm-basics
    prompt: A response ends in the middle of a sentence. What should your code check first?
    options:
      - Whether the network connection dropped during the request
      - Whether the system prompt contains conflicting instructions
      - Whether the model refused the task for safety reasons
      - Whether the stop reason says the token limit was reached
    correct: 3
    explanation: A stop reason of max_tokens means the model ran out of room. Raise the limit or ask for a shorter answer.
  - topic: llm-basics
    kind: open
    prompt: Explain to a colleague why their prompt cost more than they expected, using the words token, input and output.
    model_answer: Cost is counted in tokens, which are pieces of words, not characters or requests. Every call pays for input tokens, which include the system prompt, the whole conversation and any documents, and for output tokens, which usually cost several times more. A long pasted document or a growing chat history makes every call expensive.
    explanation: A good answer says that cost scales with tokens, that input includes everything resent, and that output is priced higher.
---
You have probably pasted a long log into a chat window and watched the answer get vague. Or asked the same question twice and got two different answers. Both make sense once you see what one API call actually contains.

## A request is a list of messages

An LLM API takes a system prompt, a list of messages and a few settings. It returns one new message. That is all.

The model keeps nothing between calls. A "conversation" exists only because your code sends the whole history again with every request. If your code drops old turns to save money, the model has truly forgotten them.

## Tokens are the unit of everything

Models do not read characters or words. They read tokens, which are chunks of text from a fixed vocabulary. A common English word is often one token. A rare word, a number or a line of code may be several. [1]

Tokens decide three things:

- **Cost.** You pay per input token and per output token. Output tokens usually cost several times more than input tokens.
- **Speed.** The model writes one token at a time, so long answers take longer. Long inputs mostly add a delay before the first token.
- **Limits.** Each model has a context window, the most tokens that input and output can use together. [2]

Because the whole history is resent, a long chat costs more with every turn. A 20-turn conversation can pay for the first message 20 times.

## Why answers change

The model does not pick a word. It produces a probability for every possible next token, and then one is sampled. Temperature controls how adventurous that sampling is. Near zero, the most likely token almost always wins. Higher values give more variety. [3]

So the same prompt can give different answers. For writing, that is often fine. For classification or extraction, use a low temperature and constrain the answer to fixed labels or a schema. Even then, do not promise identical output. Providers change hardware and models, and small differences appear.

## Reading the response

The response tells you more than its text. Two fields matter in production:

- **Usage.** Input and output token counts. Log them. They are your cost.
- **Stop reason.** Why the model stopped. A normal end, a stop sequence, a tool call, or the token limit. An answer cut off mid-sentence usually means `max_tokens` was too low.

```python
import anthropic

client = anthropic.Anthropic()
reply = client.messages.create(
    model="claude-haiku-5-5",
    max_tokens=300,
    temperature=0,
    system="Answer in one short paragraph.",
    messages=[{"role": "user", "content": "What is a context window?"}],
)
print(reply.content[0].text)
print(reply.usage.input_tokens, reply.usage.output_tokens)
if reply.stop_reason == "max_tokens":
    print("Cut off. Raise max_tokens or ask for less.")
```

## Common mistakes

- **Pasting everything.** More context is not free. It costs money, adds delay and can bury the part that matters.
- **Ignoring the stop reason.** Truncated JSON then fails to parse, far from the real cause.
- **Counting characters.** Estimate with tokens. Code, numbers and non-English text use more tokens than you expect.
- **Assuming memory.** If the user needs the model to remember something, your code has to send it.

## Try this

Send the same question five times at temperature 1 and five times at temperature 0. Compare the answers and the token counts. Then paste a long document in front of the question and see how input tokens and response time change.

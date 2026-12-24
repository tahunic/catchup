---
slug: course-context-engineering
title: "Prompting and context engineering"
dek: How to decide what the model sees, in what order, and what to leave out.
topic: context-engineering
sources:
  - {title: "Effective context engineering for AI agents (Anthropic)", url: "https://www.anthropic.com/engineering/effective-context-engineering-for-ai-agents"}
  - {title: "Lost in the Middle: How Language Models Use Long Contexts (arXiv)", url: "https://arxiv.org/abs/2307.03172"}
  - {title: "Prompt engineering overview (Claude Docs)", url: "https://platform.claude.com/docs/en/build-with-claude/prompt-engineering/overview"}
questions:
  - topic: context-engineering
    prompt: A support bot gives vague answers. Its prompt includes the full 80-page product manual. What should you try first?
    options:
      - Switch to the largest model available and keep the manual
      - Repeat the most important instruction three times
      - Send only the sections that relate to the question
      - Raise the temperature so the model explores more answers
    correct: 2
    explanation: Irrelevant text dilutes attention and costs tokens. Selecting the right sections usually helps more than a bigger model.
  - topic: context-engineering
    prompt: Where should a long reference document go in a prompt, relative to the question about it?
    options:
      - Before the question, clearly marked with tags
      - After the question, so the question is read first
      - Split into pieces between each instruction
      - In the system prompt, with the question in the same block
    correct: 0
    explanation: Put long material first and the task last, with tags that mark where the material starts and ends.
  - topic: context-engineering
    prompt: Why do examples in a prompt need to vary?
    options:
      - The model refuses prompts that repeat the same pattern
      - Varied examples are cheaper because they compress better
      - The model needs at least ten different examples to learn
      - The model copies surface features of examples it sees
    correct: 3
    explanation: Models imitate what they see, including length, tone and structure. Varied examples teach the pattern without an accidental template.
  - topic: context-engineering
    prompt: What is the best reason to explain why a rule exists in a prompt?
    options:
      - It makes the prompt longer, which improves quality
      - The model can apply the reason to cases the rule missed
      - Models ignore any rule that comes without a reason
      - It lets you skip testing the prompt on real inputs
    correct: 1
    explanation: A reason generalizes. "No markdown, because this goes to a text message" also covers cases you did not list.
  - topic: context-engineering
    kind: open
    prompt: A teammate's prompt is one long paragraph of rules and a pasted document. Suggest two concrete changes and say why each helps.
    model_answer: Move the document to the top inside tags such as document, and put the task and rules after it, so the model knows what is material and what is instruction. Turn the rules into a short list with a reason for each, so the model can apply them to cases the rules did not cover. Then test it on a few real inputs.
    explanation: A good answer separates material from instructions and makes the rules clear or explained, with a reason for each change.
---
You write a ticket for a new teammate. You would not paste the whole wiki and hope. You would say what the task is, link the two pages that matter and mention the one trap. A prompt works the same way.

## Context is a budget

Context engineering means choosing everything the model sees: the system prompt, instructions, examples, documents, tool results and the conversation so far. Anthropic describes it as finding the smallest set of high-signal tokens that gives the result you want. [1]

More is not better. Every token costs money and time, and irrelevant text competes for the model's attention. Researchers found that models use information at the start and end of a long input better than information buried in the middle. [2] Newer models handle long inputs better, but the lesson holds. Do not make the model dig.

## What a good prompt contains

Think of it as a briefing, not a spell.

- **Who reads the output and why.** "This answer goes into a text message to a customer" tells the model about length, tone and format at once.
- **The task, stated plainly.** One or two sentences.
- **Rules with reasons.** "No markdown, because the SMS gateway shows raw symbols." A reason lets the model handle cases your rule did not list. [3]
- **The material.** Documents, data, earlier results. Put long material first and the task after it, wrapped in tags so the boundaries are clear.
- **Examples, if format matters.** Two or three that vary in length and content. Models copy what they see, including details you did not intend.

## Structure helps the model and you

```python
def build_prompt(question: str, docs: list[dict]) -> str:
    sources = "\n".join(
        f'<doc id="{d["id"]}" title="{d["title"]}">\n{d["text"]}\n</doc>'
        for d in docs
    )
    return f"""<docs>
{sources}
</docs>

Answer the question using only the docs above.
Cite doc ids like [doc-3]. If the docs do not contain
the answer, say so instead of guessing.

Question: {question}"""
```

The tags separate material from instructions. That makes the prompt easier to read and to debug. It also makes it harder for text inside a document to pass as an instruction.

## Context changes during a run

In an agent, context grows with every tool call. Old tool results pile up and push the important parts out of focus. Good systems manage this on purpose. They summarize old steps, drop raw results once they have been used, and keep notes outside the context window. [1]

## Common mistakes

- **Shouting.** Capital letters and "CRITICAL" make modern models overreact. A calm sentence with a reason works better.
- **Negative-only rules.** "Do not be verbose" is weaker than "Answer in at most three sentences."
- **Untested prompts.** A prompt is code. Run it on ten real inputs, including awkward ones, before you trust it.
- **One giant prompt for everything.** If the prompt needs many branches, it may be several tasks. Split it.

## When not to spend time here

If a task fails because the model lacks a capability, such as reliable math or knowledge after its training, better wording will not fix it. Give it a tool or the data instead.

## Try this

Take a prompt you use at work. Move any pasted material to the top inside tags, rewrite the rules as a short list with one reason each, and compare five outputs before and after.

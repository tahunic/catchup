---
slug: course-agent-loops
title: "Agents and workflows"
dek: Who decides the next step, how an agent loop works, and how to tell which one a task needs.
topic: agent-loops
sources:
  - {title: "Building effective agents (Anthropic)", url: "https://www.anthropic.com/engineering/building-effective-agents"}
  - {title: "ReAct: Synergizing Reasoning and Acting in Language Models (arXiv)", url: "https://arxiv.org/abs/2210.03629"}
  - {title: "Agent SDK overview (Claude Docs)", url: "https://platform.claude.com/docs/en/agent-sdk/overview"}
questions:
  - topic: agent-loops
    prompt: In which design does the model decide the next step?
    options:
      - A workflow that calls a model in every step
      - A pipeline that routes requests by category
      - An agent that runs tools in a loop
      - A batch job that summarizes files overnight
    correct: 2
    explanation: In an agent, the model chooses which tool to call next. In a workflow, your code fixes the order of the steps.
  - topic: agent-loops
    prompt: Every incoming email must be classified, then answered with a template for its category. What should you build?
    options:
      - A workflow with a routing step
      - An agent with a search tool
      - Several agents that talk to each other
      - An agent with no step limit
    correct: 0
    explanation: The steps are known in advance. A routing workflow is cheaper, faster and easier to test than an agent.
  - topic: agent-loops
    prompt: What ends a typical agent loop?
    options:
      - The context window filling up with tool results
      - The user closing the browser tab
      - A tool returning an empty result
      - The model answering without a tool call, or a step limit
    correct: 3
    explanation: The loop continues while the model asks for tools. It stops when the model gives a final answer, or when your step limit is reached.
  - topic: agent-loops
    prompt: Why is an agent harder to test than a workflow?
    options:
      - Agents cannot be run in a test environment
      - Its path can differ on every run with the same input
      - Agents always use more expensive models
      - Workflows never call language models
    correct: 1
    explanation: The model picks the steps, so two runs can take different routes. Tests have to check outcomes, not a fixed sequence.
  - topic: agent-loops
    kind: open
    prompt: Describe one task where an agent is the right choice and one where a workflow is better, and say why for each.
    model_answer: Finding the cause of a failing test in an unfamiliar codebase suits an agent, because each file it reads changes what it should look at next. Turning each new invoice into a row in the accounting system suits a workflow, because the steps are always the same and a fixed pipeline is cheaper and easier to test.
    explanation: A good answer ties the choice to whether the steps are known in advance or depend on what is found along the way.
---
You ask a coding assistant to fix a failing test. It reads the test, opens two files, runs the suite, edits one line and runs it again. Nobody wrote that sequence down. The model chose each step. That is the difference between an agent and the pipelines you already know how to build.

## Who decides the next step

- In a **workflow**, your code decides. Step two always follows step one. A model may do the work inside a step, but the path is fixed.
- In an **agent**, the model decides. It picks a tool, sees the result and picks again, until it is done.

Anthropic's guide uses the same line and adds advice worth remembering. Start with the simplest thing that works, and add autonomy only when it pays for itself. [1]

## Common workflow patterns

Many "AI features" are workflows, and that is a good thing.

- **Chain.** Each step's output feeds the next, such as draft, check and translate.
- **Router.** A first call classifies the input and sends it down one of a few paths.
- **Parallel.** Several calls run at once, such as checking a document for different issues.
- **Evaluator loop.** One call writes, another checks, and the writer gets one more try.

These are predictable, cheap and easy to test, because you can assert each step.

## The agent loop

An agent is a loop around tool calling.

```python
def run_agent(task: str, tools: dict, max_steps: int = 12):
    messages = [{"role": "user", "content": task}]
    for _ in range(max_steps):
        reply = client.messages.create(model=MODEL, max_tokens=4000,
            tools=[t.schema for t in tools.values()], messages=messages)
        messages.append({"role": "assistant", "content": reply.content})
        calls = [b for b in reply.content if b.type == "tool_use"]
        if not calls:
            return reply  # the model is done
        results = []
        for call in calls:
            try:
                out = tools[call.name].run(**call.input)
            except Exception as error:
                out = f"Error: {error}"
            results.append({"type": "tool_result",
                            "tool_use_id": call.id, "content": out})
        messages.append({"role": "user", "content": results})
    raise RuntimeError("Step limit reached")
```

The pattern of thinking, acting and observing in turns was described in the ReAct paper. [2] Agent SDKs package this loop with ready-made tools, context handling and permissions, so you write less of it yourself. [3]

## How to choose

Ask one question. Can you write the steps down before the task starts?

| Task | Choice |
|---|---|
| Same steps every time | Workflow |
| A few known cases | Router workflow |
| Next step depends on what was just found | Agent |
| Mistakes are expensive and hard to undo | Agent with approval, or a workflow |

Debugging, research and open-ended data questions suit agents. Form processing, nightly reports and fixed transformations suit workflows.

## The costs of autonomy

- **Money and time.** Each step is a model call with a growing context.
- **Testing.** The path changes between runs, so tests must check outcomes, not steps.
- **Failure modes.** Agents loop, wander or give up. A step limit, a budget and good traces are not optional.

## Common mistakes

- **Agent first.** Many tasks that look open are a router and three fixed paths.
- **No step limit.** A confused agent will keep going until something stops it.
- **Errors that crash the loop.** Return them to the model as text so it can try another way.
- **Too many tools.** Each one costs tokens on every step and makes choices harder.

## Try this

List three AI features you have seen or want to build. For each, write the steps down. If you could, mark it as a workflow. Only the ones where you could not write the steps are candidates for an agent.

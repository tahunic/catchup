---
slug: course-agent-frameworks
title: "Agent frameworks: what they add to a plain loop"
dek: What LangGraph and similar libraries give you, what they cost, and how to decide whether to use one.
topic: agent-frameworks
sources:
  - {title: "LangGraph overview (LangChain docs)", url: "https://docs.langchain.com/oss/python/langgraph/overview"}
  - {title: "Building effective agents (Anthropic)", url: "https://www.anthropic.com/engineering/building-effective-agents"}
  - {title: "OpenAI Agents SDK documentation", url: "https://openai.github.io/openai-agents-python/"}
  - {title: "Agent SDK overview (Claude Docs)", url: "https://platform.claude.com/docs/en/agent-sdk/overview"}
questions:
  - topic: agent-frameworks
    prompt: Your agent is a 40-line loop with three tools and works well. A colleague suggests a framework. What is the strongest reason to wait?
    options:
      - Frameworks cannot call the same models as a plain loop
      - Frameworks only work with a single provider
      - The loop works, and a framework adds code to learn and debug
      - Frameworks make agents slower by design
    correct: 2
    explanation: A framework is worth it when it solves a problem you have. A small working loop is easy to read and change.
  - topic: agent-frameworks
    prompt: Which need most clearly justifies a framework like LangGraph?
    options:
      - Long runs that pause for approval and resume after a crash
      - Calling one model with one prompt in a web request
      - Formatting model output as JSON
      - Counting tokens before a request is sent
    correct: 0
    explanation: Saving state between steps, pausing and resuming are hard to build well yourself. That is where graph frameworks help most.
  - topic: agent-frameworks
    prompt: What does LangGraph model an agent as?
    options:
      - A single prompt that is repeated until it succeeds
      - A queue of messages handled by separate servers
      - A list of tools sorted by priority
      - A graph of steps that share and update a state
    correct: 3
    explanation: Nodes are steps, edges decide what runs next, and a shared state carries data between them. Saved state lets runs pause and resume.
  - topic: agent-frameworks
    prompt: You adopt a framework. What should you make sure you can still see?
    options:
      - The number of nodes in the graph
      - The exact prompts and tool calls sent to the model
      - The version of the framework installed
      - The list of providers the framework supports
    correct: 1
    explanation: Abstractions can hide what the model actually receives. When behaviour is wrong, you need the real prompts and tool calls.
  - topic: agent-frameworks
    kind: open
    prompt: In an interview you are asked whether you would use an agent framework for a new project. Give a balanced answer.
    model_answer: It depends on what the project needs. For a short agent with a few tools, I would start with a plain loop or the provider's SDK, because it is easy to read and debug. If the agent runs for a long time, must pause for human approval, resume after failures or coordinate many steps, a framework such as LangGraph saves real work. Either way I would make sure I can trace the exact prompts and tool calls.
    explanation: A good answer ties the decision to concrete needs such as persistence, approval and resumption, and mentions the cost of abstraction.
---
Job postings list LangGraph, the OpenAI Agents SDK, CrewAI and others. You have seen that an agent is a loop of 30 lines. So what do these libraries add, and when is the extra layer worth it?

## What a plain loop leaves to you

A basic agent loop calls the model, runs tools and repeats. Real systems soon need more:

- **State.** What has been done, decided and collected so far.
- **Persistence.** Saving progress so a crash or deploy does not lose a 20-minute run.
- **Pausing.** Stopping for a human to approve a step, then continuing hours later.
- **Control flow.** Branches, retries and steps that must always happen in order.
- **Streaming and tracing.** Showing progress and recording what happened.

Each is doable by hand. Together they are a fair amount of code that frameworks have already written.

## Two styles of framework

**Graph frameworks.** LangGraph models an agent as a graph. Nodes are steps, edges decide what runs next, and a shared state passes between them. Its main selling points are durable execution and human-in-the-loop support. A run can be saved at each step, paused and resumed. [1]

```python
from typing import TypedDict
from langgraph.graph import StateGraph, START, END

class State(TypedDict):
    question: str
    notes: list[str]
    answer: str

def research(state: State) -> dict:
    return {"notes": search(state["question"])}

def write(state: State) -> dict:
    return {"answer": ask(MODEL, state["question"], state["notes"])}

graph = StateGraph(State)
graph.add_node("research", research)
graph.add_node("write", write)
graph.add_edge(START, "research")
graph.add_edge("research", "write")
graph.add_edge("write", END)
app = graph.compile()
```

**Agent SDKs.** Providers ship their own. The OpenAI Agents SDK offers agents, tools, handoffs between agents and tracing in a small API. [3] The Claude Agent SDK gives you the loop behind Claude Code, with file, shell and web tools, context handling and permissions. [4] These are closer to "a good loop with batteries" than to a workflow engine.

## The cost of a framework

Anthropic's advice is to start with direct API calls, because many patterns take only a few lines. Frameworks can add layers that hide the prompts and responses, which makes debugging harder. If you use one, understand what it does underneath. [2]

Other costs are familiar from any dependency. Fast-moving APIs, upgrade work, and lock-in to the framework's way of thinking.

## How to decide

Use a plain loop or a provider SDK when:

- The agent is short-lived and has a handful of tools.
- You want full control over prompts and context.

Reach for a graph framework when:

- Runs are long and must survive crashes and deploys.
- Humans approve steps in the middle of a run.
- The flow has many fixed steps around a few agent-like parts.

## Common mistakes

- **Framework first.** Learning the framework becomes the project.
- **Lost visibility.** Always be able to see the exact prompt and tool calls. Turn on tracing from day one.
- **Using it for workflows that need no model decisions.** Your normal job queue may be enough.

## Try this

Take the agent loop from the agents lesson and list which of these it lacks: state, persistence, pausing, tracing. If two or more matter for your use case, try the same agent in LangGraph or an agent SDK and compare how much code you wrote yourself.

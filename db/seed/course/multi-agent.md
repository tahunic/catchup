---
slug: course-multi-agent
title: "Multi-agent systems and what coordination costs"
dek: When splitting work between agents helps, when it hurts, and how to tell the difference.
topic: multi-agent
sources:
  - {title: "How we built our multi-agent research system (Anthropic)", url: "https://www.anthropic.com/engineering/multi-agent-research-system"}
  - {title: "Don't Build Multi-Agents (Cognition)", url: "https://cognition.ai/blog/dont-build-multi-agents"}
  - {title: "Building effective agents (Anthropic)", url: "https://www.anthropic.com/engineering/building-effective-agents"}
questions:
  - topic: multi-agent
    prompt: Which task benefits most from several agents working in parallel?
    options:
      - Researching ten independent companies for a market report
      - Editing one function so that all its tests pass
      - Writing a single paragraph in a consistent voice
      - Answering a short question from one document
    correct: 0
    explanation: Independent subtasks can run at once in separate contexts. Tightly linked work, like one code change, suffers when split.
  - topic: multi-agent
    prompt: Two subagents build parts of a feature in parallel and the parts do not fit together. What is the most likely cause?
    options:
      - They used different temperatures
      - Each made decisions the other never saw
      - The orchestrator used too large a model
      - They ran on different servers
    correct: 1
    explanation: Each agent works with its own context. Choices made by one, such as names or formats, are invisible to the other unless shared.
  - topic: multi-agent
    prompt: What is a major cost of multi-agent systems compared with one agent?
    options:
      - They cannot use tools
      - They require a separate model provider for each agent
      - They are limited to text that fits on one page
      - They use many more tokens in total
    correct: 3
    explanation: Each agent has its own context and repeats some of the work. Anthropic reported multi-agent research used several times more tokens than chat.
  - topic: multi-agent
    prompt: An orchestrator gives a subagent the task "research the market". Why is that a poor instruction?
    options:
      - Subagents can only receive one word as a task
      - Orchestrators are not allowed to give instructions
      - It lacks scope, a goal and an output format
      - Subagents cannot do research
    correct: 2
    explanation: Subagents only know what they are told. A clear task, limits, output format and what others are covering prevents duplicated or wasted work.
  - topic: multi-agent
    kind: open
    prompt: A colleague wants five agents, one for each role in a team, to build features together. What concerns would you raise and what would you suggest instead?
    model_answer: Splitting one feature across agents means each makes decisions the others do not see, so the parts may not fit, and the system uses many more tokens. Building software is tightly linked work. I would start with one agent with good tools and context, and only use subagents for separate, read-only tasks such as searching the codebase or researching an API, with their results passed back to the main agent.
    explanation: A good answer mentions lost context between agents, the token cost, and suggests one main agent with subagents only for independent tasks.
---
A demo shows a "team" of agents: a planner, a coder, a tester and a reviewer, chatting with each other. It looks like how people work. In practice, splitting work across agents can make results better or much worse, and the cost goes up either way.

## Why split at all

A single agent has one context window. Tasks that need a lot of reading, such as research across many sources, fill it quickly. Splitting helps in two ways.

- **Parallel work.** Independent subtasks run at the same time.
- **Clean contexts.** Each subagent reads widely in its own context and returns only a short summary. The main agent's context stays focused.

Anthropic's research system uses this pattern. A lead agent plans and starts subagents, each explores one part of the question, and the lead combines their findings. On their internal research evaluation, it beat a single agent by a wide margin. [1]

## Why it often fails

Cognition, the company behind the coding agent Devin, argued the opposite for coding. [2] Their point is that agents working in parallel make decisions the others never see. One subagent picks a data format, another assumes a different one, and the pieces do not fit. Sharing full context between agents fixes that, but then you are close to a single agent again.

Both are right, for different tasks:

| Task shape | Better choice |
|---|---|
| Many independent lookups or reads | Orchestrator with subagents |
| One tightly linked change, like a feature | One agent |
| A fixed set of steps | A workflow, no agents needed |

## The costs

- **Tokens.** Each agent has its own context and repeats some reading. Anthropic reported that their multi-agent system used about 15 times the tokens of a chat. [1]
- **Coordination.** Subagents only know what they are told. Vague tasks lead to duplicated or missed work.
- **Debugging.** Failures spread across several transcripts. Tracing becomes essential.

## If you do split

```python
def research(question: str) -> str:
    plan = ask(MODEL, f"Split into 3 to 5 independent sub-questions, "
               f"one per line, no overlap:\n{question}").splitlines()
    briefs = [
        f"Research only this: {q}\nOther agents cover: {plan}\n"
        "Return at most 200 words with source URLs."
        for q in plan
    ]
    findings = run_in_parallel(run_agent, briefs)  # separate contexts
    return ask(MODEL, f"Answer {question} from these findings:\n"
               + "\n\n".join(findings))
```

Note the brief. It says what to cover, what others are covering and what to return. Anthropic found that vague subagent tasks led to duplicated work and gaps, and that detailed briefs fixed much of it. [1]

Good rules of thumb:

- Give subagents read-only or clearly separate tasks.
- Keep decisions and writes in one place, usually the main agent.
- Ask for short, structured results, not full transcripts.

## Common mistakes

- **Copying an org chart.** Roles like "manager" and "developer" add messages, not quality.
- **Splitting linked work.** Shared decisions get lost between contexts.
- **No budget.** Parallel agents can spend money very quickly.
- **Skipping the single-agent baseline.** Measure one good agent first. Add more only if it clearly wins. [3]

## Try this

Take a research question you had this week. Answer it once with one agent and once by splitting it into three independent sub-questions answered separately. Compare quality, time and total tokens.

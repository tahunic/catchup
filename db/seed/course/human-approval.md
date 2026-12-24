---
slug: course-human-approval
title: "Permissions and human approval"
dek: How to decide which actions an agent may take alone, which need a person, and which it should never take.
topic: human-approval
sources:
  - {title: "LLM06:2025 Excessive Agency (OWASP)", url: "https://genai.owasp.org/llmrisk/llm062025-excessive-agency/"}
  - {title: "Configure permissions (Claude Code docs)", url: "https://code.claude.com/docs/en/permissions"}
  - {title: "Building effective agents (Anthropic)", url: "https://www.anthropic.com/engineering/building-effective-agents"}
questions:
  - topic: human-approval
    prompt: An agent can read the customer database and send email. Which action should most clearly require approval?
    options:
      - Looking up a customer's order history
      - Drafting a reply for a human to review
      - Sending a refund email to 3,000 customers
      - Counting open support tickets
    correct: 2
    explanation: It is external, hard to undo and affects many people. Reads and drafts can usually run without approval.
  - topic: human-approval
    prompt: What does OWASP mean by excessive agency?
    options:
      - The agent has more power than its task needs
      - The model writes answers that are too confident
      - The agent runs for longer than the user expected
      - Users give the agent too many instructions at once
    correct: 0
    explanation: Extra tools, broad credentials and actions without checks turn a model mistake or an injected instruction into real damage.
  - topic: human-approval
    prompt: Users approve every agent action and soon click "yes" without reading. What is the best fix?
    options:
      - Add a warning that users must read each request
      - Ask for approval twice for every action
      - Remove approvals because users ignore them
      - Let safe actions run alone and ask only for risky ones
    correct: 3
    explanation: Too many prompts train people to approve blindly. Fewer, meaningful prompts keep attention where it matters.
  - topic: human-approval
    prompt: Why enforce an agent's limits in code rather than only in its prompt?
    options:
      - Prompts are not sent to the model on every step
      - Prompt rules can be overridden. Missing access cannot.
      - Code rules make the agent faster
      - Prompts cannot mention tools by name
    correct: 1
    explanation: Instructions can be overridden by mistakes or injected text. A tool the agent does not have, or a credential that cannot write, cannot be misused.
  - topic: human-approval
    kind: open
    prompt: You are giving an agent access to your team's cloud account to help with incidents. Describe how you would set up its permissions.
    model_answer: I would give it read-only credentials for logs, metrics and configuration, so it can investigate freely. Actions that change things, such as restarting a service or scaling up, would go through tools that ask a person to approve each one with a clear summary. Deleting resources or changing access would not be available at all. Every action would be logged.
    explanation: A good answer separates read, approve and never tiers, enforces them with credentials and tools rather than the prompt, and keeps a log.
---
An agent that can only read is a search engine with good manners. An agent that can write, send and delete can do real work, and real damage. The question is not whether to trust the model. It is which mistakes you can afford.

## Why this matters

Agents make mistakes. They misread a request, act on stale data, or follow instructions hidden in a web page or email they just read. The damage depends on what they are allowed to do. OWASP lists excessive agency as a top risk for LLM applications. It means giving an agent more functions, permissions or autonomy than the task needs. [1]

## Three tiers

Sort every action by how hard it is to undo and who it affects.

| Tier | Examples | Rule |
|---|---|---|
| Free | Read files, search, query, draft | Runs alone |
| Ask | Send email, merge code, change config, spend money | A person approves each one |
| Never | Delete production data, change access rights | Not available to the agent |

Most of an agent's value comes from the first tier. Investigation, reading and drafting cover a lot of work.

## Enforce it in code

A prompt that says "never delete anything" is a request, not a control. A confused model or an injected instruction can override it. Real limits live where the model cannot argue with them:

- **Tools.** If there is no delete tool, nothing gets deleted.
- **Credentials.** Give the agent a token that can only read. Use a separate, narrow token for each risky tool.
- **Scope.** Limit paths, tables or accounts a tool can touch, and check arguments in code.

```python
RISKY = {"send_email", "merge_pr", "restart_service"}

def run_tool(name: str, args: dict) -> str:
    if name not in TOOLS:
        return f"Error: no tool named {name}"
    if name in RISKY:
        summary = f"{name}({args})"
        if not ask_human(f"The agent wants to run {summary}. Allow?"):
            return "The user declined. Explain what you wanted to do instead."
    audit_log(name, args)
    return TOOLS[name](**args)
```

Note what happens on a decline. The agent gets a clear message and can adjust, rather than crashing.

Coding agents work the same way. Claude Code, for example, has allow, ask and deny rules for tools and commands, and modes that set how much runs without asking. [2]

## Make approvals worth reading

Approval only works if people pay attention. Ask too often and they click "yes" without reading.

- Ask only for actions in the "ask" tier.
- Show a clear summary: what, where, how many, and whether it can be undone.
- Batch similar actions into one decision when that is safe.
- Log every approval and every action, so you can review later.

## Start narrow

Anthropic advises testing agents extensively in sandboxed environments, with appropriate guardrails, before giving them more freedom. [3] Start with read-only access. Watch what the agent tries to do. Add write actions one at a time, each behind approval, and remove approval only when the record shows it is safe.

## Common mistakes

- **One powerful token.** The agent gets every permission the token has.
- **Prompt-only rules.** They are advice to the model, not limits.
- **Approval fatigue.** Too many prompts make every prompt meaningless.
- **No audit log.** Without one, you cannot tell what happened after an incident.

## Try this

List every tool an agent you use or plan to build can call. Mark each as free, ask or never. Then check one thing. Does the credential behind each tool allow more than its tier says?

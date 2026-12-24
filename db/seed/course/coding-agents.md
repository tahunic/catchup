---
slug: course-coding-agents
title: "Working well with coding agents"
dek: Instructions, context, subagents and review habits that make tools like Claude Code and Cursor reliable.
topic: coding-agents
sources:
  - {title: "Claude Code: Best practices for agentic coding (Anthropic)", url: "https://www.anthropic.com/engineering/claude-code-best-practices"}
  - {title: "AGENTS.md", url: "https://agents.md/"}
  - {title: "Manage Claude's memory (Claude Code docs)", url: "https://code.claude.com/docs/en/memory"}
questions:
  - topic: coding-agents
    prompt: A coding agent keeps running the wrong test command in your repo. What is the best lasting fix?
    options:
      - Correct it in the chat each time it happens
      - Add the right command to the instruction file
      - Switch to a larger model for every task
      - Delete the other test commands from the repo
    correct: 1
    explanation: Instruction files such as CLAUDE.md or AGENTS.md are loaded every session, so the fix applies to all future work.
  - topic: coding-agents
    prompt: Before asking an agent to build a large feature, what step improves results most?
    options:
      - Have it explore and write a plan, then review the plan
      - Ask it to start coding right away to save time
      - Give it every file in the repo in the first message
      - Tell it to never ask questions during the task
    correct: 0
    explanation: Exploring and planning first surfaces wrong assumptions while they are cheap to fix, before code is written.
  - topic: coding-agents
    prompt: Why do tests make coding agents much more effective?
    options:
      - Agents refuse to edit code without tests
      - Tests make the model run faster
      - Tests reduce the number of tokens per request
      - The agent can check its own work and fix failures itself
    correct: 3
    explanation: A clear, fast check lets the agent iterate until it passes, instead of guessing whether its change works.
  - topic: coding-agents
    prompt: When is a subagent most useful during a coding task?
    options:
      - When the main change needs every detail in one place
      - When you want two agents to edit the same file
      - When a side search would fill the main context
      - When the agent is not allowed to read files
    correct: 2
    explanation: A subagent explores in its own context and returns a short answer, so the main agent's context stays focused on the change.
  - topic: coding-agents
    kind: open
    prompt: A teammate says coding agents produce messy pull requests. Suggest three habits that would help and say why each works.
    model_answer: First, keep an instruction file with the project's commands, conventions and rules, so the agent follows them every time. Second, ask for a plan before code on bigger tasks and review it, so wrong assumptions are caught early. Third, give the agent a way to check its work, such as tests or a linter, and review the diff yourself before merging, because you are still responsible for the code.
    explanation: A good answer covers lasting instructions, planning or clear scope, a way to verify, and human review of the result.
---
You ask a coding agent for a small fix and get a 400-line diff that rewrites three files. Or it nails a tricky refactor in minutes. The difference is usually not luck. It is the context and the habits around the tool.

## Instructions that last

Every session starts with an empty context. Without help, the agent rediscovers your project each time, and makes the same wrong guesses.

Instruction files fix this. Claude Code loads CLAUDE.md files at the start of each session. [3] Many other tools read AGENTS.md, an open format for the same purpose. [2] A good one is short and specific:

```markdown
# Project notes for agents

- Run tests with `make test`. Run one file with `make test F=path`.
- Never edit files in `migrations/` that are already applied. Add a new one.
- API handlers live in `app/api/`. Each one checks auth first.
- Use the logger in `lib/log.py`, never print.
```

Add a rule when you correct the agent twice for the same thing. Remove rules it no longer needs. A long file full of generic advice gets less attention than ten lines that matter.

## Explore, plan, then code

For anything larger than a small fix, split the work. [1]

1. Ask the agent to read the relevant code and explain how it works.
2. Ask for a plan. Review it. This is where wrong assumptions are cheap to fix.
3. Let it implement the plan, then verify.

Planning first feels slower and usually saves time. A wrong plan caught in a minute beats a wrong diff caught in review.

## Give it a way to check its work

Agents do best with a clear target they can test against. Tests, type checks, a linter, a screenshot to match. With a fast check, the agent can run it, see the failure and fix it on its own. Without one, it guesses and you find out later. [1]

Writing tests first and then asking the agent to make them pass is one of the most reliable patterns.

## Manage context

- **Be specific.** "Fix the bug" is weaker than "the date filter on /orders ignores time zones. See `filters.py`."
- **Clear between tasks.** Old, unrelated context distracts. Start fresh for a new task.
- **Use subagents for side quests.** Searching a big codebase or reading docs can run in a separate context that returns only a summary. The main agent stays focused.
- **Point to examples.** "Follow the pattern in `users_api.py`" works better than a description of the pattern.

## Review like it is a colleague's work

You are still responsible for the code. Read the diff. Check that tests test something real, that errors are handled, that nothing outside the task changed. Ask the agent to explain parts you do not follow. A second agent can help review, but it does not replace your judgment.

Keep permissions sensible too. Let the agent run safe commands freely and ask for approval for anything that deletes, deploys or pushes.

## Common mistakes

- **Vague, huge tasks.** Break work into steps you can review.
- **No instruction file.** You repeat the same corrections forever.
- **Accepting unread diffs.** Bugs and odd changes slip in.
- **Fighting the tool.** If it fails twice the same way, stop and improve the context instead of retrying.

## Try this

Write or update the instruction file in one repo you work on. Include the test command, one rule the agent often breaks and one file to use as a pattern. Run the same small task before and after and compare the diffs.

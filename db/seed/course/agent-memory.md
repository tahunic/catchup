---
slug: course-agent-memory
title: "Memory and long tasks"
dek: How agents keep track of work across many steps and sessions without filling the context window.
topic: agent-memory
sources:
  - {title: "Effective context engineering for AI agents (Anthropic)", url: "https://www.anthropic.com/engineering/effective-context-engineering-for-ai-agents"}
  - {title: "Effective harnesses for long-running agents (Anthropic)", url: "https://www.anthropic.com/engineering/effective-harnesses-for-long-running-agents"}
  - {title: "MemGPT: Towards LLMs as Operating Systems (arXiv)", url: "https://arxiv.org/abs/2310.08560"}
  - {title: "Manage Claude's memory (Claude Code docs)", url: "https://code.claude.com/docs/en/memory"}
questions:
  - topic: agent-memory
    prompt: An agent works well for ten steps, then starts repeating itself and forgetting its goal. What is the most likely cause?
    options:
      - The model has a built-in limit of ten tool calls
      - Old tool results crowd the context and bury the task
      - The temperature rises as the conversation gets longer
      - The tools return errors after the tenth call
    correct: 1
    explanation: As raw results pile up, the instructions and goal take a smaller share of attention. Clearing or summarizing old results helps.
  - topic: agent-memory
    prompt: What is compaction?
    options:
      - Replacing old history with a summary of it
      - Compressing tool results into a binary format
      - Deleting the system prompt to save tokens
      - Running the same task with a smaller model
    correct: 0
    explanation: Compaction summarizes what matters, such as decisions, open problems and next steps, so the agent can continue in a fresh context.
  - topic: agent-memory
    prompt: An agent must work on a project across several sessions. What helps it most at the start of each new session?
    options:
      - Sending the full transcript of every earlier session
      - Starting fresh so earlier mistakes do not repeat
      - A larger model with a longer context window
      - A progress file with what is done and what comes next
    correct: 3
    explanation: A short, structured record outside the context lets a new session pick up quickly without replaying everything.
  - topic: agent-memory
    prompt: Why be careful about saving everything a user says into long-term memory?
    options:
      - Memory files cannot be read by later sessions
      - Long-term memory is always slower than the context window
      - Wrong or outdated facts get reused later as if true
      - Saved memories can only hold short sentences
    correct: 2
    explanation: Memory is read back as trusted context. A stale or mistaken entry quietly shapes future answers, so store less and review it.
  - topic: agent-memory
    kind: open
    prompt: Describe two ways to keep a long-running agent from losing track of its task, and when you would use each.
    model_answer: Within one session, I would clear old tool results or compact the history into a summary once the context gets long, so the goal and recent work stay in focus. Across sessions, I would have the agent keep a progress file or notes outside the context, listing what is done, what is next and key decisions, and read it at the start of each new session.
    explanation: A good answer names a within-session technique such as compaction or clearing results, and a cross-session one such as external notes.
---
You ask an agent to migrate 40 files to a new API. By file 15, it has forgotten the naming rule you gave it and starts redoing file 3. The model did not get worse. Its context did. Long tasks need memory designed on purpose.

## Why long runs degrade

Everything an agent knows sits in its context window: instructions, tool definitions, the conversation and every tool result so far. Each step adds more. This decline is known as context rot. As the context grows, the model attends less well to any single part of it. [1]

Two problems follow. The context eventually hits its limit. And long before that, the important parts get buried under old file listings and search results.

## Within one session

**Clear old tool results.** Once the agent has used a result, the raw output rarely matters. Replacing it with a one-line note keeps the record and frees space.

**Compact.** When the context gets long, summarize it. Keep decisions, open problems, files changed and the next step. Drop the rest. Then continue from the summary in a fresh context. [1]

```python
def compact(messages: list[dict], keep_last: int = 6) -> list[dict]:
    old, recent = messages[:-keep_last], messages[-keep_last:]
    summary = ask(MODEL, "Summarize this agent history for the agent "
                  "itself. Keep the goal, decisions, files changed, open "
                  "problems and the next step. Be brief.\n\n" + render(old))
    return [{"role": "user",
             "content": f"Summary of earlier work:\n{summary}"}] + recent
```

The summary prompt matters. A summary that drops one key decision can send the agent back to redo work.

## Across sessions

Some tasks span hours or days. A new session starts with an empty context. The fix is to keep notes outside it.

- **A progress file.** What is done, what is next, what was decided. The agent reads it first and updates it as it works.
- **Structured task lists.** A list of features or files with a status each. Anthropic found that long-running coding agents work better with a feature list, a progress log and git history to pick up from. [2]
- **Project memory files.** Tools such as Claude Code load instruction files like CLAUDE.md at the start of every session, so lasting rules do not have to be repeated. [4]

The MemGPT paper framed this as virtual memory. A small, fast context backed by larger storage the model pages in and out with tools. [3]

## Long-term memory about users

Some products remember facts about each user. That can help, but treat it like a cache with no automatic expiry.

- Store few, specific facts, not whole conversations.
- Let users see and delete what is stored.
- Expect stale entries. A preference from last year may no longer hold.
- Treat remembered text as untrusted if it came from content the user pasted.

## Common mistakes

- **Keeping everything.** A huge context is slower, costlier and less focused.
- **Summaries nobody tested.** Check that a compacted agent can still finish the task.
- **No external state.** A crash or a new session then loses all progress.
- **Memory as truth.** Old notes can be wrong. Prefer checking the code or data again.

## Try this

Run an agent on a task with many steps, such as reviewing every file in a folder. Log the context size per step. Then add a rule that replaces tool results older than five steps with a one-line note and compare the token use and the result.

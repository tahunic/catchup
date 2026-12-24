---
slug: course-mcp
title: "Model Context Protocol"
dek: What MCP standardizes, how servers expose tools and data, and what to check before connecting one.
topic: mcp
sources:
  - {title: "Introducing the Model Context Protocol (Anthropic)", url: "https://www.anthropic.com/news/model-context-protocol"}
  - {title: "What is the Model Context Protocol? (modelcontextprotocol.io)", url: "https://modelcontextprotocol.io/docs/getting-started/intro"}
  - {title: "MCP specification", url: "https://modelcontextprotocol.io/specification/2025-06-18"}
questions:
  - topic: mcp
    prompt: What problem does MCP mainly solve?
    options:
      - Making language models faster at answering questions
      - Letting any compatible app use the same tool integrations
      - Training models on private company data
      - Replacing REST APIs inside backend services
    correct: 1
    explanation: Without a standard, every app needs its own integration for every tool. MCP lets one server work with any compatible client.
  - topic: mcp
    prompt: In MCP, which side decides when a tool is called?
    options:
      - The MCP server, on a fixed schedule
      - The user, by typing the tool name each time
      - The model inside the client application
      - The provider that hosts the language model
    correct: 2
    explanation: The server offers tools. The client passes them to the model, which decides when to call one, often with the user's approval.
  - topic: mcp
    prompt: You find an MCP server on GitHub that reads email. What is the most important check before installing it?
    options:
      - Who wrote it, what access it gets, and what it can send out
      - Whether it uses the newest version of the protocol
      - Whether its tools have short names
      - Whether it is written in the same language as your app
    correct: 0
    explanation: A server runs with real access. Its code, its permissions and its ability to send data elsewhere decide the risk.
  - topic: mcp
    prompt: When is MCP probably not worth it?
    options:
      - When several AI tools need the same integration
      - When you want users to add their own tools
      - When the tool must work in an editor and a chat app
      - When one internal app calls two functions it owns
    correct: 3
    explanation: For a single app with a few of its own functions, plain tool calling is simpler. MCP pays off when integrations are shared.
  - topic: mcp
    kind: open
    prompt: Explain to a colleague the difference between an MCP server and an MCP client, with one example of each.
    model_answer: A server exposes capabilities, such as tools, files or data, through the protocol. For example, a server that lets you search the team's issue tracker. A client is the AI application that connects to servers and gives their tools to the model, such as Claude Code or a desktop chat app. One server can be used by many clients.
    explanation: A good answer says the server provides tools or data, the client is the AI app that uses them, and gives an example of each.
---
You want your coding assistant to read tickets from your issue tracker. You also want your chat app to read them, and next month a new AI tool. Without a standard, each one needs its own integration. The Model Context Protocol, or MCP, is that standard.

## What it is

MCP is an open protocol for connecting AI applications to tools and data. Anthropic released it in late 2024, and it has since been adopted widely by AI apps and developer tools. [1] The idea is often compared to USB-C. One kind of plug, many devices. [2]

There are three roles:

- **Host or client.** The AI application, such as an editor, a chat app or your own agent.
- **Server.** A program that exposes capabilities, such as "search tickets" or "read this folder".
- **Model.** Inside the client, it decides when to use what the servers offer.

A server can run locally, started by the client over standard input and output, or remotely over HTTP. [3]

## What a server offers

The specification defines a few kinds of capability. [3] The most important are:

- **Tools.** Functions the model can call, with a name, description and input schema. This is tool calling, standardized.
- **Resources.** Data the client can read, such as files or records.
- **Prompts.** Reusable prompt templates a user can pick.

A small server in Python looks like this:

```python
from mcp.server.fastmcp import FastMCP

mcp = FastMCP("tickets")

@mcp.tool()
def search_tickets(query: str, limit: int = 5) -> str:
    """Search open tickets by text. Returns id, title and status."""
    rows = db.search(query, limit=limit)
    return "\n".join(f"{r.id} [{r.status}] {r.title}" for r in rows)

if __name__ == "__main__":
    mcp.run()  # speaks MCP over stdin and stdout
```

Any MCP client can now use `search_tickets`. The function's docstring becomes the tool description, so write it for the model.

## Why it caught on

Before MCP, a tool built for one AI app had to be rebuilt for the next. With MCP, a company can publish one server for its product, and every compatible client can use it. That is why so many services now ship an MCP server, and why job postings mention it.

## Security is your job

An MCP server runs with real access. A local server runs on your machine with your permissions. A remote one may hold tokens to your accounts. Treat installing one like adding a dependency with production credentials.

- **Know who wrote it.** Read the code or use servers from the service's own vendor.
- **Limit access.** Give the server the narrowest token that works.
- **Watch for injection.** Tool results can contain text written by strangers, such as a ticket or an email. That text can try to steer the model. Combined with a tool that sends data out, it can leak secrets. The guardrails lesson covers this in depth.
- **Approve risky actions.** Clients can ask before running a tool. Keep that on for anything that writes or sends.

## When not to use it

If one app calls a few functions it owns, plain tool calling is simpler. MCP adds a process boundary and a protocol. It pays off when tools are shared across apps, or when users should be able to plug in their own.

## Try this

Write the small server above with one tool that reads something harmless, such as a local folder listing. Connect it to an MCP client you use, ask a question that needs it, and read the tool call and result in the client's log.

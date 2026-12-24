---
slug: course-tool-use
title: "Tool calling: letting a model ask your code for help"
dek: How a model requests a function, how your code runs it, and how to design tools it uses well.
topic: tool-use
sources:
  - {title: "Tool use overview (Claude Docs)", url: "https://platform.claude.com/docs/en/agents-and-tools/tool-use/overview"}
  - {title: "Writing effective tools for agents (Anthropic)", url: "https://www.anthropic.com/engineering/writing-tools-for-agents"}
  - {title: "Toolformer: Language Models Can Teach Themselves to Use Tools (arXiv)", url: "https://arxiv.org/abs/2302.04761"}
questions:
  - topic: tool-use
    prompt: Who actually runs the function when a model makes a tool call?
    options:
      - The model provider runs it on its own servers
      - The model runs it inside its context window
      - Your code runs it and sends the result back
      - The user's browser runs it after the reply arrives
    correct: 2
    explanation: The model only produces a request with a name and arguments. Your code decides whether to run it and returns the result.
  - topic: tool-use
    prompt: The model keeps picking the wrong one of two similar tools. What should you change first?
    options:
      - The descriptions, so each says when to use it
      - The temperature, so the model chooses more carefully
      - The order of the tools in the list you send
      - The model, to one with a larger context window
    correct: 0
    explanation: The model chooses tools from their names and descriptions. Clear descriptions that say when to use each tool fix most wrong choices.
  - topic: tool-use
    prompt: A search tool returns 2,000 rows of raw JSON. What is the main problem?
    options:
      - JSON cannot be returned as a tool result
      - The model will refuse to read results that long
      - Tool results must be shorter than the user message
      - It fills the context with tokens the model does not need
    correct: 3
    explanation: Tool results are input tokens. Return a short, relevant summary with a way to ask for more, such as paging or filters.
  - topic: tool-use
    prompt: Why should a tool's input be validated even though the model filled in a schema?
    options:
      - The schema is only checked after the tool has run
      - Valid types can still carry harmful or wrong values
      - Models never follow tool schemas exactly
      - Validation is needed to count the tokens correctly
    correct: 1
    explanation: A schema checks types, not intent. A valid file path can still point outside the folder the tool should touch.
  - topic: tool-use
    kind: open
    prompt: Describe the steps of one tool call from the user's question to the final answer.
    model_answer: My code sends the user message with the tool definitions. The model replies with a tool use block that names a tool and gives arguments. My code checks the arguments, runs the function and sends the result back as a tool result. The model then uses that result to write its answer, or asks for another tool.
    explanation: A good answer shows that the model requests, your code executes, and the result goes back in a second call.
---
Ask a model about today's weather or your order status and it can only guess. It has no network access and no view of your database. Tool calling is the mechanism that fixes that, and nearly every agent and AI feature is built on it.

## How it works

You send a request with a list of tools. Each tool has a name, a description and an input schema. [1] The model can then answer in two ways. It writes text, or it asks for a tool by returning a tool use block with the tool's name and arguments.

The model does not run anything. Your code receives the request, decides whether to run it, runs it and sends the output back in a new message. The model reads the result and continues. That might mean a final answer or another tool call.

```python
tools = [{
    "name": "get_order",
    "description": "Look up one order by its id. Use when the "
                   "user asks about the status of a specific order.",
    "input_schema": {
        "type": "object",
        "properties": {"order_id": {"type": "string"}},
        "required": ["order_id"],
    },
}]
messages = [{"role": "user", "content": "Where is order A-1043?"}]
reply = client.messages.create(model=MODEL, max_tokens=1000,
                               tools=tools, messages=messages)
for block in reply.content:
    if block.type == "tool_use":
        result = get_order(**block.input)
        messages += [
            {"role": "assistant", "content": reply.content},
            {"role": "user", "content": [{"type": "tool_result",
              "tool_use_id": block.id, "content": result}]},
        ]
```

Then you call the API again with the longer message list. Wrap this in a loop and you have the core of an agent.

The idea that models can learn when to call an API is older than today's products. Toolformer showed it in 2023. [3] What changed is that tool use is now built into every major API.

## Designing tools the model uses well

A tool is an interface for a reader that cannot ask questions. Anthropic's guide on writing tools gives advice that maps closely to good API design. [2]

- **Names and descriptions decide choices.** Say what the tool does and when to use it. Two tools with vague, similar descriptions get mixed up.
- **Fewer, bigger tools.** One `search_orders` with filters is often better than five narrow tools.
- **Return what the model needs.** Not raw database rows. A short readable summary, with IDs to ask for more.
- **Keep results small.** Every result is input tokens. Page or truncate long outputs and say so.
- **Helpful errors.** "No order A-1043. Order IDs look like A-12345." lets the model fix its call.

## Safety lives in your code

The model chooses arguments, and its choice can be influenced by anything it has read, including hostile text in a web page. So treat tool input like user input. Validate it, limit what each tool can touch, and require approval for actions that are hard to undo. The guardrails and approval lessons go deeper.

## Common mistakes

- **Trusting the schema.** Valid types are not safe values.
- **Throwing exceptions out of the loop.** Return the error as the tool result instead, so the model can recover.
- **Too many tools.** Dozens of tools cost tokens on every call and make choices harder.
- **No step limit.** A loop that calls tools needs a maximum number of turns.

## When not to use it

If your code always needs the same data, fetch it yourself and put it in the prompt. A tool call adds a round trip and a chance for the model to skip it. Use tools when the model must decide what to look up.

## Try this

Write one tool for something you can look up locally, such as a file listing. Run a question that needs it, print each request and result, then make the description vague and watch how the model's choices change.

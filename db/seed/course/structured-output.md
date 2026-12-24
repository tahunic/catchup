---
slug: course-structured-output
title: "Structured output: data your code can trust"
dek: How to get answers that match a schema, so ordinary code can depend on them.
topic: structured-output
sources:
  - {title: "Structured outputs (Claude Docs)", url: "https://platform.claude.com/docs/en/build-with-claude/structured-outputs"}
  - {title: "JSON Schema (Pydantic docs)", url: "https://docs.pydantic.dev/latest/concepts/json_schema/"}
  - {title: "Understanding JSON Schema", url: "https://json-schema.org/understanding-json-schema/about"}
questions:
  - topic: structured-output
    prompt: Your code parses JSON from a model with a regex and fails about once in fifty calls. What is the best fix?
    options:
      - Retry the call until the regex finally matches
      - Use the provider's structured output feature with a schema
      - Add "only reply with valid JSON" in capital letters
      - Lower the temperature to zero and keep the regex
    correct: 1
    explanation: Structured output constrains the model to the schema, so parsing no longer depends on the model following instructions perfectly.
  - topic: structured-output
    prompt: A schema guarantees valid JSON. What does it not guarantee?
    options:
      - That every required field is present
      - That numbers are returned as numbers
      - That the values inside are correct
      - That enum fields use one of the allowed values
    correct: 2
    explanation: The shape can be right while the content is wrong. A valid date can still be the wrong date, so check values that matter.
  - topic: structured-output
    prompt: You extract invoice data. Some invoices have no due date. How should the schema handle it?
    options:
      - Make it nullable and tell the model to use null if missing
      - Make the field required so the model always finds a date
      - Remove the field and ask for the date in a second call
      - Use a string field and accept any text the model writes
    correct: 0
    explanation: A required field pushes the model to invent a value. Allowing null gives it an honest way to say the data is absent.
  - topic: structured-output
    prompt: Why add a field such as "reasoning" before the answer fields in some schemas?
    options:
      - It makes the JSON easier for humans to read in logs
      - Providers charge less for fields that hold free text
      - The schema is invalid without at least one string field
      - The model writes fields in order, so it can think before it answers
    correct: 3
    explanation: Output is generated in order. A short reasoning field first can improve hard judgments, at the cost of more tokens.
  - topic: structured-output
    kind: open
    prompt: You are designing a schema to classify support tickets. Name two design choices that make the output more reliable and explain each.
    model_answer: Use an enum for the category, so the model can only pick from labels my code knows, and include an "other" value so it is not forced into a wrong one. Make optional details nullable instead of required, so the model does not invent values. I would also validate the result in code and log failures.
    explanation: A good answer mentions closed choices such as enums, an escape value or nullable fields, and checking values after parsing.
---
You ask a model to "return JSON" and it works in every demo. In production, one call in fifty adds a friendly sentence before the brace, or a trailing comma, and a job fails at 3 a.m. Structured output exists so you stop writing parsers for that.

## The idea

You give the API a JSON Schema, a standard way to describe the shape of data: which fields exist, their types and which are required. [3] With structured output turned on, the provider constrains generation so the response always matches that schema. [1] Your code receives data it can parse every time.

You rarely write the schema by hand. In Python, define a Pydantic model and let it produce the schema. [2] The same model then validates the response.

```python
from typing import Literal
from pydantic import BaseModel, Field
import anthropic

class Ticket(BaseModel):
    category: Literal["billing", "bug", "account", "other"]
    urgent: bool
    summary: str = Field(description="One sentence, in English")
    order_id: str | None = Field(description="null if not mentioned")

client = anthropic.Anthropic()
reply = client.messages.parse(
    model="claude-haiku-5-5",
    max_tokens=500,
    messages=[{"role": "user", "content": ticket_text}],
    output_format=Ticket,
)
ticket = reply.parsed_output
```

## Design the schema like an API

The schema is a contract, so the usual API design habits apply.

- **Closed choices.** Use enums for categories. Add an "other" value so the model is never forced into a wrong label.
- **Honest absence.** Make fields nullable when the data may not exist. A required field pushes the model to invent something.
- **Descriptions.** Field descriptions are part of the prompt. Say what goes in each field and in what format.
- **Order.** The model writes fields in order. For a hard judgment, a short reasoning field before the verdict can help. Skip it for simple extraction.
- **Small and flat.** Deeply nested schemas with many optional parts are harder to fill well. Split very large extractions into steps.

## Shape is not truth

A schema guarantees structure, not correctness. The JSON can be valid while the date is wrong, the category is a poor fit or the summary misses the point. Keep checks in code for values that matter: dates in a plausible range, IDs that exist, totals that add up. For quality, you need evals, which have their own lesson.

## Tool calls are structured output too

When a model calls a tool, it fills in the tool's input schema. Everything here applies to tool definitions as well. That is why this topic comes before tool calling on the map.

## Common mistakes

- **Regex parsing.** If the provider supports structured output, use it.
- **Everything required.** You get confident nonsense instead of null.
- **Free-text fields where a choice would do.** Your code then has to interpret the model's wording.
- **No validation after parsing.** Valid JSON with a wrong value still breaks things, just later.

## When not to use it

For answers a person will read, such as a chat reply or an essay, plain text is fine. Forcing prose into JSON can make it worse. Use structure where code consumes the result.

## Try this

Take a place in your code where you parse model output by hand. Replace it with a Pydantic model and structured output. Add one nullable field and one enum, then run twenty real inputs and count the failures before and after.

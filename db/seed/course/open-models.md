---
slug: course-open-models
title: "Running open models yourself"
dek: When self-hosting makes sense, what quantization trades away, and which tools serve models locally and at scale.
topic: open-models
sources:
  - {title: "vLLM documentation", url: "https://docs.vllm.ai/en/latest/"}
  - {title: "Ollama (GitHub)", url: "https://github.com/ollama/ollama"}
  - {title: "Quantization overview (Hugging Face Transformers)", url: "https://huggingface.co/docs/transformers/main/en/quantization/overview"}
  - {title: "llama.cpp (GitHub)", url: "https://github.com/ggml-org/llama.cpp"}
questions:
  - topic: open-models
    prompt: Which situation most clearly favours a self-hosted open model over a hosted API?
    options:
      - A prototype that needs the strongest model available
      - A feature with low traffic and no special requirements
      - Data that must never leave your own infrastructure
      - A team with no one to run GPU servers
    correct: 2
    explanation: Privacy and data residency rules are a strong reason to self-host. For most other cases, a hosted API is simpler.
  - topic: open-models
    prompt: What does 4-bit quantization trade away?
    options:
      - Some accuracy, in exchange for much less memory and faster inference
      - The ability to run the model on a GPU at all
      - Support for any language other than English
      - The model's context window, which drops to a few hundred tokens
    correct: 0
    explanation: Fewer bits per weight shrink memory use a lot. Quality usually drops a little, and more at very low bit widths.
  - topic: open-models
    prompt: You need to serve an open model to many users at once. Which tool is built for that?
    options:
      - A notebook that loads the model for each request
      - A command-line chat tool on a laptop
      - A script that runs one request at a time
      - An inference server such as vLLM with continuous batching
    correct: 3
    explanation: Serving engines batch many requests on the same GPU and manage memory carefully, which raises throughput a lot.
  - topic: open-models
    prompt: Why is "open models are free" misleading?
    options:
      - Open models always charge a licence fee per request
      - Running them costs GPUs and people, often more than an API
      - Open models can only be downloaded with a paid account
      - Each open model expires after one year
    correct: 1
    explanation: The weights may be free, but running them is not. Self-hosting tends to pay off only at high, steady volume or for privacy needs.
  - topic: open-models
    kind: open
    prompt: Your company asks whether to move an LLM feature from a hosted API to an open model. What would you compare before deciding?
    model_answer: I would compare quality on our own eval set, because the open model might not match the hosted one. Then total cost, including GPUs, engineering time and on-call, against our current API bill at real traffic. I would also weigh privacy or data residency needs, latency and how much control we need over the model. If privacy is not a hard requirement and volume is modest, the hosted API is usually simpler.
    explanation: A good answer compares quality on an eval, full running cost, privacy needs and operational effort, not only the price per token.
---
Your legal team says customer contracts cannot be sent to an outside API. Or your volume is so high that API bills dominate the budget. Or you want a model that runs offline. These are the moments when running an open model yourself is worth a look.

## What "open" means

Open-weight models publish their trained weights, so you can download and run them. Families such as Llama, Qwen, Mistral, Gemma and DeepSeek are common choices. Licences differ. Some allow nearly any use, others restrict large commercial users or certain uses. Read the licence before you build on one.

The best open models are often a step behind the strongest hosted models, but they are good enough for many tasks, especially narrow ones.

## When self-hosting makes sense

- **Privacy and data residency.** Data never leaves your infrastructure.
- **Steady, high volume.** At scale, owned GPUs can cost less than per-token prices.
- **Control.** A fixed model version that never changes under you, and freedom to fine-tune.
- **Offline or edge use.** On devices or in places without a network.

When it does not: low or spiky traffic, a small team, or a task that needs the strongest model available. The weights are free. GPUs, engineers and on-call are not.

## Quantization

A model's weights are numbers, usually stored in 16 bits each. A model with 8 billion parameters then needs about 16 GB just for weights. Quantization stores them with fewer bits, such as 8 or 4. That cuts memory by half or more and often speeds up inference, with a small loss of quality. [3] Very low bit widths lose more.

Quantization is what makes a capable model fit on a laptop or a single consumer GPU.

## Tools for running models

- **Ollama.** The easiest way to run models locally. One command downloads and runs a quantized model, with a local API. [2]
- **llama.cpp.** The engine behind much local inference. Efficient on CPUs and Apple silicon, using the GGUF file format. [4]
- **vLLM.** A serving engine for production. It batches many requests together on the same GPU and manages memory carefully, which raises throughput a lot. It offers an API compatible with OpenAI's, so client code changes little. [1]

```python
# After: vllm serve Qwen/Qwen2.5-7B-Instruct
# Or locally: ollama run qwen2.5:7b  (then use port 11434)
from openai import OpenAI

client = OpenAI(base_url="http://localhost:8000/v1", api_key="unused")
reply = client.chat.completions.create(
    model="Qwen/Qwen2.5-7B-Instruct",
    messages=[{"role": "user", "content": "Summarize: " + contract_text}],
    max_tokens=300,
    temperature=0,
)
print(reply.choices[0].message.content)
```

Because many servers speak the same API, you can often switch between hosted and self-hosted models by changing a base URL.

## What you take on

- **Hardware.** GPUs with enough memory, and capacity for peak traffic.
- **Operations.** Deploys, monitoring, scaling, security updates.
- **Evaluation.** Test each model and quantization level on your own eval set.
- **Upgrades.** New models arrive often. Plan how you test and switch.

## Common mistakes

- **Comparing token prices only.** Count GPUs, idle time and engineering hours.
- **Skipping the eval.** A cheaper model that fails your task is not cheaper.
- **Ignoring licences.** Some forbid uses you might plan.
- **Production on a laptop tool.** Use a serving engine for real traffic.

## Try this

Install Ollama and run a small instruct model. Send it ten inputs from a feature you know, and compare quality and speed with the hosted model you use today.

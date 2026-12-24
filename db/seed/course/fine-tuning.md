---
slug: course-fine-tuning
title: "Fine-tuning and when it is worth it"
dek: What fine-tuning changes, how LoRA makes it cheap, and why most teams should try prompts and retrieval first.
topic: fine-tuning
sources:
  - {title: "LoRA: Low-Rank Adaptation of Large Language Models (arXiv)", url: "https://arxiv.org/abs/2106.09685"}
  - {title: "QLoRA: Efficient Finetuning of Quantized LLMs (arXiv)", url: "https://arxiv.org/abs/2305.14314"}
  - {title: "PEFT documentation (Hugging Face)", url: "https://huggingface.co/docs/peft/index"}
questions:
  - topic: fine-tuning
    prompt: Your model needs to answer questions about policies that change every month. What fits best?
    options:
      - Fine-tune the model on the policies every month
      - Retrieval over the current policies at question time
      - A longer system prompt that lists last year's policies
      - A larger model that already knows the policies
    correct: 1
    explanation: Facts that change belong in retrieval. Fine-tuning is slow to update and models do not reliably learn facts from it.
  - topic: fine-tuning
    prompt: Which goal is a good fit for fine-tuning?
    options:
      - A consistent output style or format that prompts cannot hold
      - Teaching the model this week's product prices
      - Fixing a retrieval system that finds the wrong documents
      - Making the model follow instructions it already follows
    correct: 0
    explanation: Fine-tuning is good at behaviour, such as style, format or a narrow task. It is a poor way to add changing facts.
  - topic: fine-tuning
    prompt: What does LoRA change during fine-tuning?
    options:
      - It retrains every weight of the model from scratch
      - It removes layers to make the model smaller
      - It changes only the tokenizer and the vocabulary
      - It trains small added matrices and freezes the base
    correct: 3
    explanation: LoRA learns small low-rank updates. That needs far less memory and storage, and one base model can serve many adapters.
  - topic: fine-tuning
    prompt: What should you have before you start fine-tuning?
    options:
      - A model with the largest possible context window
      - At least one million training examples
      - An eval set and a strong prompt baseline to beat
      - A plan to retrain the model every day
    correct: 2
    explanation: Without an eval and a baseline, you cannot tell whether the fine-tuned model is better than a good prompt.
  - topic: fine-tuning
    kind: open
    prompt: A manager asks you to fine-tune a model so it "knows our product". How do you respond?
    model_answer: I would ask what we want to improve. If it is answering questions about the product, retrieval over our docs is faster to build, easy to update and can cite sources. Fine-tuning is better for behaviour, such as a fixed format or a narrow classification task at low cost. I would first measure a good prompt with retrieval on an eval set, and only fine-tune if a clear gap remains.
    explanation: A good answer separates knowledge from behaviour, recommends retrieval for product facts and asks for an eval and baseline before fine-tuning.
---
Someone suggests fine-tuning a model "so it knows our product". It sounds like the obvious way to make a model yours. Often it is the slowest and most fragile way to get there. Knowing when fine-tuning helps, and when it does not, is what interviewers look for.

## What fine-tuning does

Fine-tuning continues training an existing model on your own examples. Each example is an input and the output you want. The model's weights shift so that it produces outputs more like yours.

It is good at changing **behaviour**:

- A consistent format or style that prompts cannot hold reliably.
- A narrow task, like classification or extraction, done well by a small, cheap model.
- Shorter prompts, because instructions are learned instead of repeated.

It is poor at adding **knowledge**. Models learn facts from fine-tuning unreliably, they still make things up, and the facts are frozen at training time. For product docs, policies and anything that changes, retrieval is the better tool.

## The order to try things

1. **A good prompt** with examples.
2. **Retrieval,** if the model needs your facts.
3. **A stronger or cheaper model,** tested on your eval.
4. **Fine-tuning,** if a clear gap remains and you have the data.

Each step is cheaper and faster to change than the next.

## LoRA: fine-tuning without the full cost

Full fine-tuning updates every weight. For large models that needs a lot of GPU memory and produces a full copy of the model.

LoRA, short for low-rank adaptation, freezes the original weights and trains small added matrices instead. The paper reported up to 10,000 times fewer trainable parameters for GPT-3, with similar quality. [1] QLoRA goes further by keeping the base model in 4-bit precision during training, so even large models can be tuned on a single GPU. [2]

The result is an adapter of a few megabytes. One base model can serve many adapters for different tasks. Libraries such as Hugging Face PEFT make this a few lines of code. [3]

```python
from peft import LoraConfig, get_peft_model
from transformers import AutoModelForCausalLM

base = AutoModelForCausalLM.from_pretrained("Qwen/Qwen2.5-1.5B-Instruct")
config = LoraConfig(
    r=16,                      # size of the low-rank update
    lora_alpha=32,
    target_modules=["q_proj", "v_proj"],
    task_type="CAUSAL_LM",
)
model = get_peft_model(base, config)
model.print_trainable_parameters()  # a small fraction of the total
# then train with your usual trainer on input and output pairs
```

Some hosted providers also offer fine-tuning through their APIs, so you do not need your own GPUs.

## Data is the real work

- **Quality over quantity.** A few hundred clean, consistent examples often beat thousands of noisy ones.
- **Match production.** Train on inputs like the ones the model will see.
- **Hold out a test set.** Never evaluate on training examples.
- **Watch for forgetting.** A narrowly tuned model can get worse at other things.

## Costs people forget

- Collecting and cleaning data, again whenever needs change.
- Retraining when the base model is replaced by a better one.
- Hosting, if you tune an open model.
- Evals to prove the tuned model actually beats a good prompt.

## Common mistakes

- **Fine-tuning for facts.** Use retrieval.
- **No baseline.** Without a strong prompt to compare against, you cannot tell if tuning helped.
- **Messy data.** The model learns your inconsistencies too.
- **Forgetting the upgrade path.** Next year's base model may beat your tuned one out of the box.

## Try this

Pick one task where you considered fine-tuning. Write the best prompt you can with three examples, and run it on 20 real inputs. If it already reaches your quality bar, you have saved weeks. If not, note exactly what fails. That is your fine-tuning target.

---
slug: course-rag
title: "Retrieval-augmented generation"
dek: How to make a model answer from your documents, cite them, and admit when they do not say.
topic: rag
sources:
  - {title: "Retrieval-Augmented Generation for Knowledge-Intensive NLP Tasks (arXiv)", url: "https://arxiv.org/abs/2005.11401"}
  - {title: "Introducing Contextual Retrieval (Anthropic)", url: "https://www.anthropic.com/news/contextual-retrieval"}
  - {title: "Lost in the Middle: How Language Models Use Long Contexts (arXiv)", url: "https://arxiv.org/abs/2307.03172"}
questions:
  - topic: rag
    prompt: A RAG assistant gives a wrong answer. What should you check first?
    options:
      - Whether a larger model would have answered correctly
      - Whether the retrieved chunks contained the right answer
      - Whether the temperature was set to zero
      - Whether the system prompt was long enough
    correct: 1
    explanation: Most RAG failures are retrieval failures. If the answer was not in the retrieved text, no model can give it reliably.
  - topic: rag
    prompt: Why tell the model to say "I don't know" when the context lacks the answer?
    options:
      - Otherwise it may fill the gap with a plausible guess
      - Models cannot read context without that instruction
      - It makes the retrieval step return more chunks
      - Providers require it for retrieval-based apps
    correct: 0
    explanation: Without permission to decline, models tend to answer anyway, often by inventing details that sound right.
  - topic: rag
    prompt: When does RAG fit better than putting all documents in the context window?
    options:
      - When the documents fit easily in one request
      - When the answer needs every document at once
      - When documents rarely change and are very short
      - When the collection is large or changes often
    correct: 3
    explanation: Retrieval sends only the relevant parts, which keeps cost and delay low and lets you update the index without changing prompts.
  - topic: rag
    prompt: What is the main benefit of asking the model to cite chunk ids in its answer?
    options:
      - Citations make the answer shorter and cheaper
      - Citations make the retrieval step more accurate
      - Users and evals can check each claim against its source
      - Citations stop the model from using its own knowledge
    correct: 2
    explanation: Citations make answers checkable. A reader can verify a claim, and an eval can test whether claims match their sources.
  - topic: rag
    kind: open
    prompt: A RAG system answers some questions well and others badly. Describe how you would find out which part is failing.
    model_answer: I would collect the failing questions and look at what retrieval returned for each. If the right chunk was missing, the problem is retrieval, such as chunking, the embedding model or missing keyword search. If the right chunk was there but the answer was still wrong, the problem is generation, such as the prompt or the model. I would measure both parts separately.
    explanation: A good answer separates retrieval from generation and checks the retrieved chunks before changing the prompt or model.
---
Your team wants a chatbot that answers questions about internal docs. The model has never seen those docs, and they change every week. Fine-tuning is slow and hard to update. Retrieval-augmented generation, or RAG, is the usual answer.

## The idea

RAG has two steps. First, retrieve the passages most relevant to the question. Then give them to the model with an instruction to answer from them. The model writes the answer, but your documents supply the facts. The name comes from a 2020 paper that combined a retriever with a generator and beat larger models on knowledge questions. [1]

The previous lessons covered the parts: embeddings, a vector index and chunked documents. RAG connects them.

```python
def answer(question: str) -> str:
    hits = search(question, limit=6)  # vector search over chunks
    context = "\n".join(
        f'<chunk id="{h.id}" source="{h.url}">\n{h.text}\n</chunk>'
        for h in hits
    )
    prompt = f"""<context>
{context}
</context>

Answer using only the context. Cite chunk ids like [c12].
If the context does not contain the answer, say you do not know.

Question: {question}"""
    return ask(MODEL, prompt)
```

## Three instructions that matter

- **Answer only from the context.** Otherwise the model mixes in its own knowledge, which may be outdated or wrong for your company.
- **Allow "I don't know".** Without it, models fill gaps with confident guesses.
- **Cite sources.** Citations let users check answers, and let you test whether each claim is supported.

## Where RAG fails

When a RAG system gives a bad answer, check the retrieved chunks before anything else. There are two very different failures:

- **Retrieval failure.** The right passage was never found. Fix chunking, add context to chunks, add keyword search or a reranker. Anthropic reported that combining these cut failed retrievals by roughly two thirds. [2]
- **Generation failure.** The right passage was there, but the model ignored or misread it. Fix the prompt, reduce noise or try a stronger model.

Too many chunks can hurt too. Models use information at the start and end of a long context better than in the middle. [3] Send fewer, better chunks rather than everything that scored above a threshold.

## RAG or a long context window?

Context windows are now large enough to hold many documents. If your whole knowledge base fits easily and rarely changes, putting it all in the prompt, with caching, can be simpler and very accurate. RAG wins when the collection is large, changes often, or has permissions that differ per user. Retrieval also keeps cost and delay low because each request sends only a few pages.

## Measure both halves

Build a small test set of real questions with the chunk that answers each. Then measure:

- **Retrieval.** Is the right chunk in the top results?
- **Answers.** Is the answer correct and supported by its citations?

The evals lessons cover how to build and grade this.

## Common mistakes

- **Tuning the prompt for a retrieval problem.** Look at what was retrieved first.
- **No permission filter.** Retrieval must respect who may read what.
- **Stale index.** Documents change. Re-index on edits and deletions.
- **No "I don't know" path.** Users trust a system that admits gaps more than one that guesses.

## Try this

Take ten real questions about your docs. For each, print the top five retrieved chunks before the model answers. Count how often the right chunk is there. That number tells you where to spend your next hour.

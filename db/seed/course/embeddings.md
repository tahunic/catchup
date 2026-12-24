---
slug: course-embeddings
title: "Embeddings: meaning as numbers"
dek: What an embedding is, how similarity search works, and when it beats keyword search.
topic: embeddings
sources:
  - {title: "Sentence-BERT: Sentence Embeddings using Siamese BERT-Networks (arXiv)", url: "https://arxiv.org/abs/1908.10084"}
  - {title: "MTEB: Massive Text Embedding Benchmark (arXiv)", url: "https://arxiv.org/abs/2210.07316"}
  - {title: "Sentence Transformers documentation", url: "https://www.sbert.net/"}
  - {title: "Embeddings (Claude Docs)", url: "https://platform.claude.com/docs/en/build-with-claude/embeddings"}
questions:
  - topic: embeddings
    prompt: A user searches for "cancel my plan" and the help article is titled "Ending your subscription". Why can embedding search find it?
    options:
      - Embeddings store every synonym of every word
      - Similar meanings get vectors that are close together
      - The embedding model rewrites the query into the title
      - Embedding search ignores the words and uses the URL
    correct: 1
    explanation: Embeddings place texts with similar meaning near each other, even when they share no words.
  - topic: embeddings
    prompt: You switch to a new embedding model. What must you do with the stored vectors?
    options:
      - Re-embed all documents with the new model
      - Nothing, because all models use the same space
      - Convert them with a simple scaling formula
      - Keep the old vectors and embed only new queries
    correct: 0
    explanation: Each model has its own vector space. Vectors from two models cannot be compared, so the whole collection has to be embedded again.
  - topic: embeddings
    prompt: A user searches for the error code "ERR_4021". Embedding search returns loosely related pages. What is the likely reason?
    options:
      - The vector index is too small for error codes
      - Embeddings can only be made for full sentences
      - Exact codes carry little meaning for embeddings
      - The query was too short to fit in a vector
    correct: 2
    explanation: Embeddings capture meaning, not exact strings. Codes, names and IDs are better served by keyword search, which is why hybrid search exists.
  - topic: embeddings
    prompt: What does cosine similarity compare?
    options:
      - The number of words two texts have in common
      - The length of two texts measured in tokens
      - How many times a query word appears in a document
      - The direction of two vectors, regardless of length
    correct: 3
    explanation: Cosine similarity measures the angle between two vectors. A value near 1 means the texts are close in meaning.
  - topic: embeddings
    kind: open
    prompt: Explain to a colleague what an embedding is and give one use other than search.
    model_answer: An embedding is a list of numbers that a model produces for a piece of text, placed so that texts with similar meaning are close together. You can compare them with cosine similarity. Besides search, they are useful for finding duplicates, such as the same news story from two sites, or for grouping support tickets by theme.
    explanation: A good answer says it is a vector where closeness means similar meaning, and names a use such as deduplication, clustering or recommendations.
---
You search your company wiki for "how to roll back a deploy" and get nothing, because the page is called "Reverting a release". Keyword search matches words. Embeddings match meaning.

## What an embedding is

An embedding model turns a piece of text into a fixed-length list of numbers, a vector. It is trained so that texts with similar meaning get vectors that point in similar directions. "Reverting a release" and "roll back a deploy" end up close together. "Release notes template" ends up further away.

Sentence-BERT made this practical for whole sentences in 2019. Before it, comparing many sentences with a transformer was too slow for search. [1] Today you can call a hosted embedding API or run an open model locally with a library such as Sentence Transformers. [3] [4]

## Comparing vectors

The usual measure is cosine similarity. It looks at the angle between two vectors and returns a value up to 1, where higher means closer in meaning.

```python
from sentence_transformers import SentenceTransformer

model = SentenceTransformer("BAAI/bge-small-en-v1.5")
docs = ["Reverting a release", "Release notes template",
        "Setting up a new laptop"]
doc_vecs = model.encode(docs, normalize_embeddings=True)
query = model.encode("how to roll back a deploy",
                     normalize_embeddings=True)

scores = doc_vecs @ query  # cosine, because vectors are normalized
for doc, score in sorted(zip(docs, scores), key=lambda p: -p[1]):
    print(f"{score:.2f}  {doc}")
```

This app uses the same small model to find duplicate news stories and to link related lessons.

## What embeddings are good at

- **Semantic search.** Find text by meaning, the basis of retrieval-augmented generation.
- **Deduplication.** Two articles about the same event have very close vectors.
- **Clustering.** Group tickets or feedback by theme without labels.
- **Recommendations.** "More like this" for documents or products.

## Picking a model

Models differ in quality, vector size, languages and cost. The MTEB benchmark compares them across many tasks and is a good place to build a shortlist. [2] As with chat models, test on your own data. A small open model is often good enough and costs nothing per call.

Bigger vectors are not always better. They use more storage and make search slower. Many teams use 384 to 1,024 dimensions.

## Common mistakes

- **Mixing models.** Vectors from different models live in different spaces. Never compare them. A model change means embedding everything again.
- **Expecting exact matching.** Error codes, product IDs and names carry little meaning, so embeddings handle them poorly. Combine with keyword search for those.
- **Embedding huge texts.** A whole 40-page document becomes one blurry vector. Split it first. The lesson on preparing documents covers how.
- **Asymmetric text.** Queries are short and documents are long. Some models expect a prefix such as "query:" for one side. Check the model card.

## When not to use them

If users search by exact terms, such as part numbers or log lines, start with keyword search. It is simpler, faster and easier to explain. Add embeddings when people describe what they want in their own words.

## Try this

Embed ten titles from your own docs and three questions a colleague might ask. Print the similarity scores. Then try one question with an exact error code and see where embeddings stop helping.

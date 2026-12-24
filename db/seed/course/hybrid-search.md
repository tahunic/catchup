---
slug: course-hybrid-search
title: "Hybrid search and reranking"
dek: How to combine keyword and vector search, then reorder results so the best ones come first.
topic: hybrid-search
sources:
  - {title: "Okapi BM25 (Wikipedia)", url: "https://en.wikipedia.org/wiki/Okapi_BM25"}
  - {title: "Reciprocal Rank Fusion outperforms Condorcet and individual Rank Learning Methods (Cormack et al.)", url: "https://plg.uwaterloo.ca/~gvcormac/cormacksigir09-rrf.pdf"}
  - {title: "Cross-Encoder usage (Sentence Transformers)", url: "https://www.sbert.net/docs/cross_encoder/usage/usage.html"}
  - {title: "Introducing Contextual Retrieval (Anthropic)", url: "https://www.anthropic.com/news/contextual-retrieval"}
questions:
  - topic: hybrid-search
    prompt: Users search for exact error codes and also ask questions in plain language. What setup fits best?
    options:
      - Vector search only, with a larger embedding model
      - Keyword search only, with more synonyms added
      - Keyword and vector search together, with results merged
      - A language model that reads every document per query
    correct: 2
    explanation: Keyword search handles exact strings and vector search handles meaning. Combining them covers both kinds of query.
  - topic: hybrid-search
    prompt: Why does reciprocal rank fusion use ranks instead of raw scores?
    options:
      - Keyword and vector scores are on different scales
      - Ranks are cheaper to store in a database
      - Raw scores are not available from vector search
      - Ranks make the search run in parallel
    correct: 0
    explanation: A BM25 score and a cosine similarity cannot be compared directly. Ranks put both lists on the same footing.
  - topic: hybrid-search
    prompt: Why is a cross-encoder reranker usually applied to only the top 20 to 50 results?
    options:
      - It can only compare documents of the same length
      - It needs the vector index to be rebuilt each time
      - It returns the same order as vector search after 50
      - It reads each query and document pair, which is slow at scale
    correct: 3
    explanation: A cross-encoder reads the query and document together. That is accurate but too slow to run on the whole collection.
  - topic: hybrid-search
    prompt: What is BM25?
    options:
      - A neural model that turns text into vectors
      - A keyword ranking formula based on term frequency
      - A method to compress embeddings to fewer dimensions
      - A benchmark for comparing embedding models
    correct: 1
    explanation: BM25 scores documents by how often query words appear, weighted by how rare those words are across the collection.
  - topic: hybrid-search
    kind: open
    prompt: Your RAG system misses answers for queries that contain product codes. Describe how you would improve retrieval and how you would check the change helped.
    model_answer: I would add keyword search such as BM25 next to the vector search, and merge the two result lists with reciprocal rank fusion. Then I might rerank the top results with a cross-encoder. To check, I would use a test set of real queries, including some with product codes, and compare how often the right chunk is in the top five before and after.
    explanation: A good answer adds keyword search for exact terms, combines the lists, and measures retrieval on a test set before and after.
---
Your RAG system handles "how do I reset my password" well. Then someone searches for "error E4021" and gets pages about errors in general. Embeddings capture meaning, but an error code has little meaning. This is the gap hybrid search fills.

## Two kinds of search

- **Keyword search** matches the words in the query. The standard ranking formula is BM25. It scores a document higher when query words appear often in it and are rare across the collection. [1] It is excellent for names, codes and exact phrases.
- **Vector search** matches meaning. It finds "ending your subscription" for "cancel my plan", which keyword search misses.

Each fails where the other succeeds. Hybrid search runs both and merges the results.

## Merging with reciprocal rank fusion

You cannot simply add a BM25 score to a cosine similarity. They are on different scales. Reciprocal rank fusion, or RRF, uses ranks instead. Each document gets 1 divided by a constant plus its rank, summed across the lists. [2] A document that ranks well in both lists rises to the top.

```python
def rrf(result_lists: list[list[str]], k: int = 60) -> list[str]:
    scores: dict[str, float] = {}
    for results in result_lists:
        for rank, doc_id in enumerate(results, start=1):
            scores[doc_id] = scores.get(doc_id, 0) + 1 / (k + rank)
    return sorted(scores, key=scores.get, reverse=True)

keyword_ids = bm25_search(query, limit=50)
vector_ids = vector_search(query, limit=50)
merged = rrf([keyword_ids, vector_ids])[:20]
```

The constant k, often 60, keeps a single first place from dominating. RRF has no other settings to tune, which is why it is a common default.

## Reranking

Both searches compare a query with documents that were processed separately. That is fast but rough. A reranker reads the query and each candidate together and scores how well the candidate answers it. Models that do this are called cross-encoders. [3]

Cross-encoders are more accurate and much slower, so use them as a second stage. Retrieve 20 to 50 candidates quickly, rerank them, and keep the top few for the model. Hosted reranking APIs exist too.

Anthropic measured the stack. Adding BM25 to embeddings, plus context added to each chunk, cut failed retrievals by about half. Adding a reranker on top brought the cut to about two thirds. [4]

## Where to run it

You may not need new systems. Postgres has full-text search, and pgvector adds vectors, so both queries can run in one database. Many search engines and vector databases also offer hybrid search built in.

## Common mistakes

- **Adding scores directly.** Different scales make one list dominate. Use ranks or normalize carefully.
- **Reranking everything.** Rerank a short list only.
- **No test set.** Without real queries and known answers, you cannot tell if the change helped.
- **Skipping the basics.** If chunks are bad, no ranking fixes them. Check document preparation first.

## When not to bother

If your queries are mostly natural questions and your test set already finds the right chunk almost every time, hybrid search adds complexity for little gain. It earns its place when exact terms matter or recall is falling short.

## Try this

Pick ten real queries, including two with exact codes or names. Run keyword search and vector search separately, then merge them with the RRF function above. Count how often the right result lands in the top five for each approach.

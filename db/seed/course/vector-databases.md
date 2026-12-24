---
slug: course-vector-databases
title: "Vector databases: finding the nearest neighbours fast"
dek: How vector indexes work, what they trade away for speed, and when Postgres is enough.
topic: vector-databases
sources:
  - {title: "Efficient and robust approximate nearest neighbor search using HNSW graphs (arXiv)", url: "https://arxiv.org/abs/1603.09320"}
  - {title: "pgvector: open-source vector similarity search for Postgres (GitHub)", url: "https://github.com/pgvector/pgvector"}
  - {title: "Hierarchical Navigable Small Worlds (Pinecone)", url: "https://www.pinecone.io/learn/series/faiss/hnsw/"}
questions:
  - topic: vector-databases
    prompt: What does "approximate" mean in approximate nearest neighbour search?
    options:
      - The returned vectors are rounded to fewer decimals
      - The distances shown are estimates, not real values
      - Results may miss some true nearest neighbours to gain speed
      - Only half of the stored vectors are searched each time
    correct: 2
    explanation: An index such as HNSW finds very close matches quickly, but it can skip a few of the true best ones. Recall measures how many it finds.
  - topic: vector-databases
    prompt: Your app already uses Postgres and has 300,000 documents. What is a sensible first choice for vector search?
    options:
      - The pgvector extension with an HNSW index
      - A separate managed vector database cluster
      - A new search engine written for this project
      - Comparing the query to every vector in Python
    correct: 0
    explanation: At this size, pgvector keeps vectors next to the rest of your data, with joins, transactions and backups you already have.
  - topic: vector-databases
    prompt: Users must only see documents from their own team. Where should that filter happen?
    options:
      - In the prompt, by asking the model to ignore other teams
      - After the model answers, by removing other team names
      - In a separate database that is queried later
      - In the vector query itself, together with the similarity search
    correct: 3
    explanation: Filtering in the query keeps other teams' text out of the results and out of the model's context. A prompt is not a permission system.
  - topic: vector-databases
    prompt: Search quality drops after you raise HNSW speed settings. Which setting most likely caused it?
    options:
      - The number of dimensions in each stored vector
      - A smaller search list, which checks fewer candidates
      - The distance function, changed from cosine to dot product
      - The size of the database connection pool
    correct: 1
    explanation: A smaller candidate list, called ef_search in pgvector, makes queries faster but lowers recall.
  - topic: vector-databases
    kind: open
    prompt: Your team debates adding a dedicated vector database. What questions would you ask before deciding?
    model_answer: How many vectors will we store, and how fast must queries be? Do we need to filter by fields such as team or date in the same query? Can our existing Postgres with pgvector meet that, so we avoid another system to run, back up and keep in sync? I would measure recall and latency on a copy of our data first.
    explanation: A good answer asks about scale, latency, filtering and operations cost, and suggests measuring before adding a new system.
---
You have embedded 500,000 support articles. A user asks a question, you embed it, and now you need the 10 closest vectors. Comparing against every vector works for a few thousand. At millions, with many users, it is too slow. That is the job of a vector index.

## The core trade-off

Exact search compares the query with every stored vector. It is always right and gets slower as data grows.

Approximate nearest neighbour search, or ANN, builds an index that finds very close matches without checking everything. It is much faster. The price is that it can miss a few of the true best matches. The share it finds is called recall, and you tune the index to balance recall and speed.

## How HNSW works

HNSW is the most common index today. [1] It builds a graph where each vector links to some of its neighbours, in several layers. The top layers have few nodes and long links, like motorways. The bottom layer has every node and short links, like local streets.

A search starts at the top, moves towards the query, drops a layer and repeats. It reaches the right neighbourhood in a few hops instead of visiting every point. [3]

Two settings matter most:

- **Build quality.** More links per node give better recall, more memory and slower inserts.
- **Search breadth.** How many candidates the search keeps in play. Larger means better recall and slower queries. In pgvector this is `ef_search`.

## Postgres is often enough

You do not always need a new database. The pgvector extension adds a vector column type, distance operators and HNSW indexes to Postgres. [2] This app uses it.

```sql
create extension if not exists vector;
create table docs (
  id bigint primary key,
  team_id int not null,
  body text not null,
  embedding vector(384)
);
create index on docs using hnsw (embedding vector_cosine_ops);

-- 10 closest documents for one team
select id, body
from docs
where team_id = $1
order by embedding <=> $2
limit 10;
```

The benefit is that vectors live next to everything else. Joins, transactions, permissions and backups work as they always have.

Dedicated vector databases make sense at very large scale, with heavy write traffic, or when you need features such as built-in hybrid search. Measure before you add one. Each new system means more to run, monitor and keep in sync.

## Filtering

Real queries need filters: this team, this product, last 90 days. Filtering and ANN interact badly if the filter removes most candidates after the index has picked them. You can get fewer results than asked for. Check how your database handles filtered queries. pgvector offers iterative scans that keep searching until enough rows pass the filter. [2]

Permissions belong in the query. Never fetch other users' documents and hope the prompt tells the model to ignore them.

## Common mistakes

- **No index.** Exact search is fine in a test and slow in production.
- **Wrong distance.** Use the distance your embedding model was trained for, usually cosine.
- **Never measuring recall.** Compare ANN results with exact search on a sample of queries.
- **A second database too early.** It adds sync bugs and cost before it adds value.

## Try this

Load a few thousand rows into a local Postgres with pgvector. Run one query with and without the HNSW index using `explain analyze`. Then compare the top 10 results of both and count how many match.

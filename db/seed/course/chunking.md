---
slug: course-chunking
title: "Preparing documents for retrieval"
dek: How to split, clean and label documents so that search finds the right passage.
topic: chunking
sources:
  - {title: "Introducing Contextual Retrieval (Anthropic)", url: "https://www.anthropic.com/news/contextual-retrieval"}
  - {title: "Sentence Transformers documentation", url: "https://www.sbert.net/"}
  - {title: "Retrieval-Augmented Generation for Knowledge-Intensive NLP Tasks (arXiv)", url: "https://arxiv.org/abs/2005.11401"}
questions:
  - topic: chunking
    prompt: Why not embed each 40-page document as a single vector?
    options:
      - Embedding models refuse inputs longer than one page
      - One vector blurs many topics, so passages are hard to find
      - Large vectors cannot be stored in a normal database
      - The model would charge for every page twice
    correct: 1
    explanation: A single vector averages everything in the document. Smaller chunks let a specific question match the passage that answers it.
  - topic: chunking
    prompt: A chunk reads "Revenue grew 3% over the previous quarter." Why might it be hard to retrieve?
    options:
      - It lacks context such as the company and the quarter
      - It is too short to produce an embedding at all
      - Numbers cannot be turned into embeddings
      - It contains a percentage sign, which breaks search
    correct: 0
    explanation: Without the company name and period, the chunk does not match questions that mention them. Adding short context to each chunk fixes this.
  - topic: chunking
    prompt: What is the main reason to give chunks some overlap?
    options:
      - It reduces the total number of chunks to store
      - It makes the embedding model run faster
      - Overlap is required by most vector databases
      - An idea cut at a boundary stays whole in one chunk
    correct: 3
    explanation: Overlap means an idea that crosses a boundary is still complete in at least one chunk.
  - topic: chunking
    prompt: What should you store next to each chunk besides its text and vector?
    options:
      - A copy of the whole original document
      - The prompt that will later use the chunk
      - Metadata such as source, title, section and date
      - The answer the model gave the last time
    correct: 2
    explanation: Metadata lets you filter, cite sources and show users where an answer came from.
  - topic: chunking
    kind: open
    prompt: You are indexing an internal wiki with long Markdown pages. Describe how you would split it and what you would store for each chunk.
    model_answer: I would split on headings first, so each chunk is one section, and split long sections further at paragraphs to about a few hundred tokens with a small overlap. I would keep the page title and heading path in each chunk's text so it has context. For each chunk I would store the page URL, title, section and last edit date, so I can filter, cite and refresh it.
    explanation: A good answer splits along the document's structure, keeps chunks a moderate size, adds context and stores metadata for filtering and citations.
---
Your retrieval system returns a chunk that says "Yes, this is supported since version 4." Supported what? The chunk lost its heading when it was split. Most retrieval problems start before any search happens, when documents are prepared.

## Why split at all

Retrieval-augmented generation finds relevant passages and gives them to the model. [3] To find a passage, it must exist as its own unit with its own vector. One vector for a whole document blurs every topic in it together. A precise question then matches a vague average.

So documents are split into chunks, usually a paragraph to a page long. Each chunk is embedded and stored separately.

## How to split

There is no single right size. Some starting rules:

- **Follow the structure.** Split on headings, then on paragraphs. A section about refunds should be one chunk, not half of two.
- **Moderate size.** A few hundred tokens is a common start. Too small and a chunk lacks context. Too large and it gets blurry again.
- **Some overlap.** Repeat a sentence or two between neighbouring chunks, so ideas that cross a boundary stay whole.
- **Respect units.** Do not cut tables, code blocks or lists in the middle.

```python
def chunk_markdown(page_title: str, text: str, max_words: int = 250):
    chunks, heading, buffer = [], "", []
    def flush():
        if buffer:
            body = " ".join(buffer)
            chunks.append(f"{page_title} > {heading}\n{body}")
            buffer.clear()
    for block in text.split("\n\n"):
        if block.startswith("#"):
            flush()
            heading = block.lstrip("# ").strip()
        elif len(" ".join(buffer + [block]).split()) > max_words:
            flush()
            buffer.append(block)
        else:
            buffer.append(block)
    flush()
    return chunks
```

Note the first line of each chunk. It repeats the page title and heading, so the chunk carries its own context.

## Add context to every chunk

A chunk that says "Revenue grew 3%" does not mention the company or the quarter. A question about them will not match. Anthropic's contextual retrieval adds a short, generated sentence to each chunk that places it in its document before embedding. In their tests, that cut failed retrievals by about a third, and by more when combined with keyword search and reranking. [1] Prepending the title and heading path, as above, is the free version of the same idea.

## Clean before you index

- Strip navigation, footers, cookie banners and repeated boilerplate.
- Convert PDFs and HTML to clean text and check the result. Tables often come out garbled.
- Remove duplicates, or the same paragraph fills all your top results.

## Store metadata

Keep the source URL, title, section, date and owner next to each chunk. You will need them to filter by team or date, to cite sources in answers and to re-index a page when it changes.

## Common mistakes

- **Fixed character splits.** Cutting every 1,000 characters splits words, tables and code.
- **Losing headings.** Chunks without context are hard to find and hard to read.
- **Never looking.** Print 20 random chunks before you index. Problems are usually obvious.
- **Indexing once.** Documents change. Plan how updates and deletions reach the index.

## Try this

Take one long page from your own docs. Split it two ways, by fixed size and by headings with the title added. Embed both and run three real questions. Compare which chunks come back first.

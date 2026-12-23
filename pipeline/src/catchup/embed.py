"""Embeddings from a small open model that runs locally, so there is no second API key."""

from functools import lru_cache
from typing import Protocol

MODEL = "BAAI/bge-small-en-v1.5"  # 384 dimensions, matches vector(384) in the schema


class Embedder(Protocol):
    def __call__(self, texts: list[str]) -> list[list[float]]: ...


@lru_cache(maxsize=1)
def _model():
    from fastembed import TextEmbedding

    return TextEmbedding(MODEL)


def embed(texts: list[str]) -> list[list[float]]:
    return [vec.tolist() for vec in _model().embed(texts)] if texts else []

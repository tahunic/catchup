"""Records every model and tool call.

Spans always go to Postgres, which powers the Runs page. If Langfuse keys are set they
are sent there too.
"""

import os
import time
from collections.abc import Iterator
from contextlib import contextmanager
from dataclasses import dataclass

import psycopg

PREVIEW = 4000


@dataclass
class Span:
    input: str = ""
    output: str = ""
    model: str | None = None
    input_tokens: int = 0
    output_tokens: int = 0
    cost: float = 0.0


def _langfuse():
    if not (os.getenv("LANGFUSE_PUBLIC_KEY") and os.getenv("LANGFUSE_SECRET_KEY")):
        return None
    from langfuse import Langfuse

    return Langfuse()


class Tracer:
    def __init__(self, conn: psycopg.Connection, kind: str):
        self.conn = conn
        self.kind = kind
        self.run_id: int = conn.execute(
            "insert into runs (kind) values (%s) returning id", (kind,)
        ).fetchone()["id"]
        self._langfuse = _langfuse()
        self._root = (
            self._langfuse.start_observation(name=f"{kind} run {self.run_id}")
            if self._langfuse
            else None
        )

    @contextmanager
    def span(self, step: str, input: str = "", *, is_model: bool = False) -> Iterator[Span]:
        span, started, error = Span(input=input), time.monotonic(), None
        child = self._root and self._root.start_observation(
            name=step, as_type="generation" if is_model else "span", input=input
        )
        try:
            yield span
        except Exception as exc:
            error = f"{type(exc).__name__}: {exc}"
            raise
        finally:
            self._save(step, span, round((time.monotonic() - started) * 1000), error)
            if child:
                _end(child, span, error)

    def _save(self, step: str, span: Span, ms: int, error: str | None) -> None:
        texts = [_preview(text) for text in (span.input, span.output, error)]
        self.conn.execute(
            """insert into spans (run_id, step, model, input_tokens, output_tokens, cost_usd,
                                  duration_ms, input, output, error)
               values (%s, %s, %s, %s, %s, %s, %s, %s, %s, %s)""",
            (
                self.run_id,
                step,
                span.model,
                span.input_tokens,
                span.output_tokens,
                span.cost,
                ms,
                *texts,
            ),
        )

    def finish(self, status: str, note: str = "", issue_id: int | None = None) -> None:
        self.conn.execute(
            "update runs set status=%s, note=%s, issue_id=%s, finished_at=now() where id=%s",
            (status, note, issue_id, self.run_id),
        )
        if self._root:
            self._root.update(output=f"{status}: {note}")
            self._root.end()
            self._langfuse.flush()


def _end(child, span: Span, error: str | None) -> None:
    fields = {"output": span.output}
    if span.model:
        fields |= {
            "model": span.model,
            "usage_details": {"input": span.input_tokens, "output": span.output_tokens},
            "cost_details": {"total": span.cost},
        }
    if error:
        fields |= {"level": "ERROR", "status_message": error}
    child.update(**fields)
    child.end()


def _preview(text: str | None) -> str | None:
    if text is None:
        return None
    text = text.replace("\x00", "")
    return text if len(text) <= PREVIEW else text[:PREVIEW] + "\n[cut]"

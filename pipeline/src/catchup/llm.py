"""The only place that calls the Claude API. Adds tracing, cost and the monthly budget."""

import time
from typing import Any, TypeVar

import anthropic
import psycopg
from pydantic import BaseModel, ValidationError

from .config import Settings, cost
from .tracing import Span, Tracer

T = TypeVar("T", bound=BaseModel)


class BudgetExceeded(RuntimeError):
    pass


class LLM:
    def __init__(
        self, conn: psycopg.Connection, tracer: Tracer, settings: Settings, client: Any = None
    ):
        if client is None and not settings.api_key:
            raise SystemExit("ANTHROPIC_API_KEY is not set.")
        self.conn, self.tracer, self.settings = conn, tracer, settings
        # tracing.py records every call with its prompt and answer. The SDK's own OpenTelemetry
        # spans would reach Langfuse too, through the provider Langfuse registers, as extra
        # traces without content.
        self.client = client or anthropic.Anthropic(
            api_key=settings.api_key, max_retries=4, open_telemetry=False
        )

    def check_budget(self) -> None:
        spent = float(
            self.conn.execute(
                "select coalesce(sum(cost_usd), 0) as spent from spans "
                "where created_at >= date_trunc('month', now())"
            ).fetchone()["spent"]
        )
        if spent >= self.settings.monthly_budget:
            raise BudgetExceeded(
                f"Spent ${spent:.2f} of the ${self.settings.monthly_budget:.2f} monthly budget. "
                "Raise MONTHLY_BUDGET_USD to continue."
            )

    def create(self, step: str, *, model: str, trace_input: str, **request: Any) -> Any:
        self.check_budget()
        cost(model, 0, 0)  # refuse unpriced models before spending anything
        with self.tracer.span(step, trace_input, is_model=True) as span:
            reply = self.client.messages.create(model=model, **request)
            _record(span, model, reply)
            return reply

    def ask(
        self,
        step: str,
        shape: type[T],
        *,
        model: str,
        system: str,
        prompt: str,
        max_tokens: int = 12_000,
    ) -> T:
        """One question, one answer that matches `shape`. Retries once if it does not."""
        schema = anthropic.transform_schema(shape)
        for attempt in range(2):
            reply = self.create(
                step,
                model=model,
                trace_input=prompt,
                max_tokens=max_tokens,
                system=system,
                messages=[{"role": "user", "content": prompt}],
                output_config={"format": {"type": "json_schema", "schema": schema}},
            )
            if reply.stop_reason == "refusal":
                raise RuntimeError(f"{step}: the model declined the request")
            try:
                return shape.model_validate_json(text_of(reply))
            except ValidationError:
                if attempt or reply.stop_reason == "max_tokens":
                    raise
                time.sleep(1)
        raise AssertionError("unreachable")


def text_of(reply: Any) -> str:
    return "".join(block.text for block in reply.content if block.type == "text")


def _record(span: Span, model: str, reply: Any) -> None:
    usage = reply.usage
    span.model = model
    # Cached tokens are billed at a different rate. Counting them in full keeps the cap safe.
    span.input_tokens = (
        usage.input_tokens
        + (getattr(usage, "cache_read_input_tokens", 0) or 0)
        + (getattr(usage, "cache_creation_input_tokens", 0) or 0)
    )
    span.output_tokens = usage.output_tokens
    server = getattr(usage, "server_tool_use", None)
    searches = (getattr(server, "web_search_requests", 0) or 0) if server else 0
    span.cost = cost(model, span.input_tokens, span.output_tokens, searches)
    parts = []
    for block in reply.content:
        if block.type == "text":
            parts.append(block.text)
        elif block.type in ("tool_use", "server_tool_use"):
            parts.append(f"[{block.name}] {block.input}")
    span.output = "\n".join(parts)

import os
from dataclasses import dataclass
from pathlib import Path

from dotenv import load_dotenv

ROOT = Path(__file__).resolve().parents[3]
load_dotenv(ROOT / ".env")

# USD per million tokens (input, output). Check these when you change models:
# https://platform.claude.com/docs/en/about-claude/pricing
# A model that is missing here is refused, so the budget can never be bypassed by accident.
PRICES = {
    "claude-haiku-5-5": (0.10, 0.50),
    "claude-sonnet-5-6": (2.00, 10.00),
    "claude-opus-5-5": (4.00, 20.00),
}
HAIKU_LONG_PROMPT = 100_000  # Haiku 5.5 costs five times more above this size
WEB_SEARCH_PRICE = 0.01  # per search


@dataclass(frozen=True)
class Settings:
    database_url: str
    owner_email: str
    api_key: str
    model_fast: str
    model_smart: str
    monthly_budget: float


def settings() -> Settings:
    url = os.getenv("DATABASE_URL")
    if not url:
        raise SystemExit("DATABASE_URL is not set. Copy .env.example to .env first.")
    return Settings(
        database_url=url,
        owner_email=os.getenv("OWNER_EMAIL", "").strip().lower(),
        api_key=os.getenv("ANTHROPIC_API_KEY", ""),
        model_fast=os.getenv("MODEL_FAST") or "claude-haiku-5-5",
        model_smart=os.getenv("MODEL_SMART") or "claude-sonnet-5-6",
        monthly_budget=float(os.getenv("MONTHLY_BUDGET_USD") or 5),
    )


def cost(model: str, input_tokens: int, output_tokens: int, searches: int = 0) -> float:
    if model not in PRICES:
        raise ValueError(f"No price for {model}. Add it to PRICES in config.py.")
    price_in, price_out = PRICES[model]
    if model == "claude-haiku-5-5" and input_tokens > HAIKU_LONG_PROMPT:
        price_in, price_out = price_in * 5, price_out * 5
    tokens = (input_tokens * price_in + output_tokens * price_out) / 1_000_000
    return tokens + searches * WEB_SEARCH_PRICE

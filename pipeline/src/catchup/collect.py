"""Collects recent items, embeds them and marks repeats."""

import calendar
import json
import re
from dataclasses import dataclass
from datetime import UTC, datetime, timedelta
from html import unescape
from urllib.parse import urlencode

import feedparser
import psycopg
import yaml

from . import web
from .config import ROOT
from .db import vector
from .embed import Embedder
from .tracing import Tracer

FEEDS = ROOT / "pipeline" / "feeds.yaml"
MAX_AGE = timedelta(days=7)
# Cosine similarity above which two items count as the same story. Raise it if different
# stories get merged, lower it if repeats get through.
SAME_STORY = 0.90


@dataclass
class Item:
    url: str
    source: str
    title: str
    summary: str
    published_at: datetime


def parse_feed(source: str, body: bytes) -> list[Item]:
    items = []
    for entry in feedparser.parse(body).entries:
        when = entry.get("published_parsed") or entry.get("updated_parsed")
        url = entry.get("link", "")
        if not when or not url.startswith("http") or not entry.get("title"):
            continue
        published = datetime.fromtimestamp(calendar.timegm(when), UTC)
        items.append(
            Item(url, source, plain(entry.title), plain(entry.get("summary", ""))[:600], published)
        )
    return items


def parse_hacker_news(body: bytes) -> list[Item]:
    items = []
    for hit in json.loads(body)["hits"]:
        url = hit.get("url") or f"https://news.ycombinator.com/item?id={hit['objectID']}"
        published = datetime.fromtimestamp(hit["created_at_i"], UTC)
        items.append(Item(url, "Hacker News", hit["title"], "", published))
    return items


def plain(html: str) -> str:
    return re.sub(r"\s+", " ", unescape(re.sub(r"<[^>]+>", " ", html))).replace("\x00", "").strip()


def fetch_all(tracer: Tracer) -> list[Item]:
    config = yaml.safe_load(FEEDS.read_text())
    now = datetime.now(UTC)
    since = now - MAX_AGE
    query = urlencode(
        {
            "tags": "story",
            "numericFilters": f"points>={config['hacker_news_min_points']},"
            f"created_at_i>{int(since.timestamp())}",
            "hitsPerPage": 200,
        }
    )
    jobs = [("Hacker News", f"https://hn.algolia.com/api/v1/search_by_date?{query}")]
    jobs += [(feed["name"], feed["url"]) for feed in config["feeds"]]

    items: list[Item] = []
    for name, url in jobs:
        try:
            with tracer.span(f"collect {name}", url) as span:
                body = web.get(url)
                found = parse_hacker_news(body) if name == "Hacker News" else parse_feed(name, body)
                recent = [i for i in found if since < i.published_at <= now]
                span.output = f"{len(recent)} recent items"
                items += recent
        except Exception as error:  # one broken feed must not stop the issue
            print(f"  {name}: {error}")
    return items


def store(conn: psycopg.Connection, items: list[Item], embed: Embedder) -> int:
    """Saves new items. An item close to an earlier one is linked to it and skipped later."""
    known = {
        row["url"]
        for row in conn.execute(
            "select url from items where url = any(%s)", ([i.url for i in items],)
        )
    }
    fresh = list({i.url: i for i in items if i.url not in known}.values())
    fresh.sort(key=lambda i: i.published_at)
    vectors = embed([f"{i.title}. {i.summary}" for i in fresh])
    for item, values in zip(fresh, vectors, strict=True):
        vec = vector(values)
        near = conn.execute(
            """select coalesce(duplicate_of, id) as id, 1 - (embedding <=> %s::vector) as similarity
               from items where fetched_at > now() - interval '21 days' and embedding is not null
               order by embedding <=> %s::vector limit 1""",
            (vec, vec),
        ).fetchone()
        duplicate = near["id"] if near and near["similarity"] >= SAME_STORY else None
        conn.execute(
            """insert into items (url, source, title, summary, published_at, embedding,
                                  duplicate_of)
               values (%s, %s, %s, %s, %s, %s::vector, %s) on conflict (url) do nothing""",
            (item.url, item.source, item.title, item.summary, item.published_at, vec, duplicate),
        )
    return len(fresh)

"""Fetching pages. URLs come from feeds and from a model, so treat them as untrusted."""

import ipaddress
import socket
from urllib.parse import urljoin, urlsplit

import httpx
import trafilatura

HEADERS = {"User-Agent": "Catchup/0.1 (personal news reader)"}
MAX_BYTES = 3_000_000


class Blocked(ValueError):
    pass


def check_public(url: str) -> None:
    """Refuse anything that is not a public web address, such as cloud metadata endpoints."""
    parts = urlsplit(url)
    if parts.scheme not in ("http", "https") or not parts.hostname or parts.username:
        raise Blocked(f"Not a public web address: {url}")
    if parts.port not in (None, 80, 443):
        raise Blocked(f"Port not allowed: {url}")
    for info in socket.getaddrinfo(parts.hostname, None):
        if not ipaddress.ip_address(info[4][0]).is_global:
            raise Blocked(f"Private address: {url}")


def get(url: str, *, accept: tuple[str, ...] = ()) -> bytes:
    with httpx.Client(headers=HEADERS, timeout=20, follow_redirects=False) as client:
        for _ in range(5):
            check_public(url)
            with client.stream("GET", url) as reply:
                if reply.is_redirect:
                    url = urljoin(url, reply.headers["location"])
                    continue
                reply.raise_for_status()
                kind = reply.headers.get("content-type", "")
                if accept and not any(a in kind for a in accept):
                    raise Blocked(f"Unexpected content type {kind!r}: {url}")
                body = b""
                for chunk in reply.iter_bytes():
                    body += chunk
                    if len(body) > MAX_BYTES:
                        raise Blocked(f"Page too large: {url}")
                return body
    raise Blocked(f"Too many redirects: {url}")


def read_article(url: str, limit: int = 12_000) -> str:
    html = get(url, accept=("html", "text/plain"))
    text = trafilatura.extract(html, include_comments=False, include_tables=True) or ""
    return text[:limit]

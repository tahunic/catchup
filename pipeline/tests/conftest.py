import hashlib
import math
import os
import re
from types import SimpleNamespace as NS

import pytest

from catchup import db
from catchup.config import Settings
from catchup.llm import LLM
from catchup.seed import seed
from catchup.tracing import Tracer

TEST_DB = os.getenv("TEST_DATABASE_URL", "postgres://catchup:catchup@localhost:5432/catchup_test")
SETTINGS = Settings(TEST_DB, "owner@example.com", "", "claude-haiku-5-5", "claude-sonnet-5-6", 5.0)


def fake_embed(texts):
    """Word-hash vectors: shared words give similar vectors. No model download needed."""
    result = []
    for text in texts:
        vec = [0.0] * 384
        for word in re.findall(r"[a-z0-9]+", text.lower()):
            vec[int(hashlib.md5(word.encode()).hexdigest(), 16) % 384] += 1
        norm = math.sqrt(sum(v * v for v in vec)) or 1
        result.append([v / norm for v in vec])
    return result


def reply(*blocks, stop="end_turn", tokens=(1000, 500)):
    usage = NS(input_tokens=tokens[0], output_tokens=tokens[1])
    return NS(content=list(blocks), stop_reason=stop, usage=usage)


def text(value):
    return NS(type="text", text=value)


def tool(name, tool_id="t1", **arguments):
    return NS(type="tool_use", name=name, id=tool_id, input=arguments)


class FakeClient:
    """Answers with scripted replies, or with a function of the request."""

    def __init__(self, *script):
        self.script, self.requests = list(script), []
        self.messages = self

    def create(self, **request):
        self.requests.append(request)
        step = self.script.pop(0)
        return step(request) if callable(step) else step


@pytest.fixture
def conn():
    assert "test" in TEST_DB.rsplit("/", 1)[-1], "refusing to wipe a database not named test"
    with db.connect(TEST_DB) as connection:
        connection.execute("drop schema public cascade")
        connection.execute("create schema public")
        db.migrate(connection)
        seed(connection)
        yield connection


@pytest.fixture
def tracer(conn):
    return Tracer(conn, "test")


@pytest.fixture
def make_llm(conn, tracer):
    def make(*script, settings=SETTINGS):
        return LLM(conn, tracer, settings, client=FakeClient(*script))

    return make

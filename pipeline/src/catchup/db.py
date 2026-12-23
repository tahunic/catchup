import psycopg
from psycopg.rows import dict_row

from .config import ROOT

MIGRATIONS = ROOT / "db" / "migrations"


def connect(url: str) -> psycopg.Connection:
    # Autocommit, so traces survive a run that crashes. Multi-step writes use conn.transaction().
    return psycopg.connect(url, autocommit=True, row_factory=dict_row)


def migrate(conn: psycopg.Connection) -> list[str]:
    conn.execute("create table if not exists schema_migrations (name text primary key)")
    done = {row["name"] for row in conn.execute("select name from schema_migrations")}
    applied = []
    for path in sorted(MIGRATIONS.glob("*.sql")):
        if path.name in done:
            continue
        with conn.transaction():
            conn.execute(path.read_text())
            conn.execute("insert into schema_migrations values (%s)", (path.name,))
        applied.append(path.name)
    return applied


def vector(values: list[float]) -> str:
    return "[" + ",".join(f"{v:.6f}" for v in values) + "]"

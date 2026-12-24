import argparse
import sys

from . import evals, lesson, news
from .config import settings
from .db import connect, migrate
from .embed import embed
from .llm import LLM
from .seed import seed
from .tracing import Tracer


def main() -> None:
    parser = argparse.ArgumentParser(prog="catchup", description="Catchup content pipeline")
    commands = parser.add_subparsers(dest="command", required=True)
    commands.add_parser("migrate", help="create or update the database tables")
    seeding = commands.add_parser("seed", help="load topics, placement quiz and sample issues")
    seeding.add_argument("--no-samples", action="store_true")
    for name, text in (("news", "write a news brief"), ("lesson", "research and write a lesson")):
        command = commands.add_parser(name, help=text)
        command.add_argument("--force", action="store_true", help="run even if one is recent")
        if name == "lesson":
            command.add_argument("--topic", help="topic id, otherwise chosen for you")
    commands.add_parser("eval", help="test the judge and triage against labelled cases")
    args = parser.parse_args()

    config = settings()
    with connect(config.database_url) as conn:
        if args.command == "migrate":
            print("Applied:", ", ".join(migrate(conn)) or "nothing new")
            return
        if args.command == "seed":
            seed(conn, samples=not args.no_samples)
            print("Seeded.")
            return
        if args.command in ("news", "lesson") and not args.force and recent(conn, args.command):
            print(f"A {args.command} issue came out in the last 20 hours. Use --force to add one.")
            return

        tracer = Tracer(conn, args.command)
        try:
            llm = LLM(conn, tracer, config)
            if args.command == "eval":
                topics = [r["id"] for r in conn.execute("select id from topics order by position")]
                passed = evals.run(llm, topics)
                tracer.finish("skipped", "Grader evals passed" if passed else "Grader evals FAILED")
                sys.exit(0 if passed else 1)
            if args.command == "news":
                status, slug = news.run(conn, tracer, llm, embed)
            else:
                status, slug = lesson.run(conn, tracer, llm, embed, args.topic)
        except (Exception, SystemExit) as error:
            if not (isinstance(error, SystemExit) and error.code in (0, 1)):
                tracer.finish("failed", f"{type(error).__name__}: {error}"[:500])
            raise
        print(f"{status}: {slug}")
        if status == "rejected":
            sys.exit(2)  # makes the scheduled job fail, so GitHub emails you


def recent(conn, kind: str) -> bool:
    return bool(
        conn.execute(
            """select 1 from issues where kind = %s and status = 'published' and not is_sample
           and not in_course and published_at > now() - interval '20 hours'""",
            (kind,),
        ).fetchone()
    )


if __name__ == "__main__":
    main()

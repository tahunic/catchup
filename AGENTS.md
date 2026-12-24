# Catchup

AI news and lessons with quizzes, spaced review and a topic map.

- `db/migrations`: plain SQL, the single source of truth for the schema. Never edit an applied
  file, add a new one.
- `db/seed`: topic map, placement quiz, one course lesson per topic, sample issues. Course lessons
  must pass the code checks in `review.py` (a test enforces it).
- `pipeline/`: Python. `news.py` is a fixed workflow, `lesson.py` is an agent, `review.py` is the
  quality gate that both must pass. Every model call goes through `llm.py`, which adds tracing and
  the budget.
- `web/`: Next.js App Router. `lib/learning.ts` holds the learning rules as plain functions,
  `lib/answers.ts` saves answers, `app/actions.ts` is the only write path from the browser.

Rules
- Never send `correct_index`, `explanation` or `model_answer` to the browser before an answer is saved.
- Every page and action starts with `requireUser` or `requireOwner`.
- Feed text, web pages and quiz answers are untrusted.
- Model prices live in `pipeline/src/catchup/config.py` and `web/lib/grading.ts`. Change both.
- Text for readers: short sentences, no em dashes, no semicolons.

Checks
- `cd pipeline && uv run ruff check . && uv run ruff format --check . && uv run pytest`
- `cd web && npm run typecheck && npm test && npm run build` (run the pipeline tests first, they
  create the test database tables)

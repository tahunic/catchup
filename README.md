# Catchup

A personal app for software engineers who want to catch up on AI and stay there.

- **News** on Tuesday and Friday. Three to five stories, about five minutes, each with why it matters to you.
- **A course** of 25 lessons, one per topic, ready from the first day. The home page suggests the most useful one you are ready for.
- **A lesson** on Sunday, about eight minutes, that goes deeper on the most valuable topic you have not learned yet.
- **A quiz** after each one. Questions you miss come back after 2, 5, 13 and 33 days.
- **A map** of 25 topics that AI engineer roles ask for, showing what you know and what you have missed.
- **Stats**: progress weighted by job demand, accuracy, weekly streak and weak spots.

![Today page](docs/today.png)

## How it works

```mermaid
flowchart LR
  subgraph Actions [GitHub Actions, on a schedule]
    N[News workflow<br>collect, deduplicate, rate, write]
    L[Lesson agent<br>search, read, write]
    Q{Quality gate<br>code checks and a model judge}
    N --> Q
    L --> Q
    Q -- one rewrite --> N
    Q -- one rewrite --> L
  end
  Q -- passed --> DB[(Postgres and pgvector)]
  Q -- failed twice --> R[Kept as rejected, never shown]
  DB <--> W[Next.js app]
  W --> U[You and invited friends]
  U -- quiz results choose the next lesson --> DB
```

| What AI engineer roles ask for | Where to find it here |
|---|---|
| Workflows and agents | `pipeline/src/catchup/news.py` is a workflow, `lesson.py` is an agent |
| Embeddings and vector search | `collect.py` finds repeated stories, `lesson.py` searches past issues, `publish.py` links related lessons |
| Evals | `review.py` checks every draft, `evals.py` checks the graders against labelled cases |
| Tracing | `tracing.py` records every model and tool call, shown on the Runs page and in Langfuse |
| Guardrails | The agent can only open pages that its searches returned, private addresses are blocked, and it has no tool that can change anything |
| Cost control | `llm.py` stops at a monthly budget and refuses models without a known price |

## Run it on your computer

You need Docker, Node 22 or newer, and [uv](https://docs.astral.sh/uv/).

```bash
cp .env.example .env            # set OWNER_EMAIL to your email
docker compose up -d --wait

cd pipeline
uv run catchup migrate
uv run catchup seed

cd ../web
npm install
npm run dev
```

Open http://localhost:3000 and sign in with the email you set. The course, three sample issues and the placement quiz work without any keys. Without an Anthropic key, you grade your own written answers.

To create real issues, add `ANTHROPIC_API_KEY` to `.env`, then run these in `pipeline`:

```bash
uv run catchup news                  # write a news brief now
uv run catchup lesson                # let the agent pick a topic
uv run catchup lesson --topic mcp    # or choose one
uv run catchup eval                  # test the graders, costs a few cents
```

The first run downloads a small embedding model. It runs on your machine and needs no key.

## Put it online

Both the database and the web app run on [Railway](https://railway.com), in one project.

1. **Database.** Create a Railway project and add a Postgres database to it. Open its Connect tab and copy the public network connection URL into `DATABASE_URL` in your local `.env`. Then run `uv run catchup migrate` and `uv run catchup seed` once. Add `--no-samples` to leave out the sample issues. The course always loads.
2. **Web app.** In the same project, add a service from this GitHub repository. In its settings, set the root directory to `/web` and the watch paths to `/web/**`, so it only redeploys when the web app changes. Under Networking, generate a domain. Add these variables:
   - `DATABASE_URL`: `${{Postgres.DATABASE_URL}}`, which uses Railway's private network
   - `OWNER_EMAIL`, `ANTHROPIC_API_KEY`
   - `NEXTAUTH_URL`: the address of your app, such as `https://your-app.up.railway.app`
   - `NEXTAUTH_SECRET`: the output of `openssl rand -base64 32`
   - `GITHUB_CLIENT_ID` and `GITHUB_CLIENT_SECRET`: see the next step
3. **Sign-in.** On GitHub, open Settings, Developer settings, OAuth Apps and create an app. The callback URL is `https://your-app.up.railway.app/api/auth/callback/github`. `OWNER_EMAIL` must be a verified email on your GitHub account.
4. **Schedule.** In this repository, open Settings, Secrets and variables, Actions. Add the secrets `DATABASE_URL`, `OWNER_EMAIL` and `ANTHROPIC_API_KEY`. `DATABASE_URL` here must be the public connection string, because GitHub Actions runs outside Railway. Run the Publish workflow by hand once. When it works, add the variable `PUBLISH_ENABLED` with the value `true`.

A push to `main` that changes `db/` runs the Publish workflow too. It applies new migrations and loads the seed, including edited course lessons.

If an issue fails the quality check, the workflow fails and GitHub can notify you. The reason is on the Runs page.

GitHub pauses scheduled workflows in public repositories after 60 days without activity. A private repository does not have that problem.

## Invite friends

Open **People** at the bottom of the app and add the email address on their GitHub account. They get their own map, reviews and stats, and read the same issues as you. Their own results decide which course lesson they see next. Your results decide the Sunday topic. Nobody else can sign in, and removing someone takes effect at once.

## Change it

| To change | Edit |
|---|---|
| Topics and how much each one counts | `db/seed/topics.yaml`, then run `catchup seed` |
| Course lessons | `db/seed/course/<topic>.md`, then run `catchup seed`. A new topic needs a lesson too. |
| News sources | `pipeline/feeds.yaml` |
| Tone, length and quiz rules | `pipeline/src/catchup/prompts.py` |
| Review intervals and mastery | `web/lib/learning.ts` |
| Days and times | `.github/workflows/publish.yml` |
| Models and budget | `MODEL_FAST`, `MODEL_SMART` and `MONTHLY_BUDGET_USD` |

The demand score of each topic is a judgment based on job posting analyses from 2026, not a measurement.

## Tests

```bash
cd pipeline && uv run pytest    # creates the test tables, so run it first
cd web && npm test
```

Both use the `catchup_test` database that Docker creates. The tests script the model's replies, so they cost nothing.

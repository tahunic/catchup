create extension if not exists vector;

create table topics (
  id text primary key,
  position int not null,
  stage text not null,
  title text not null,
  summary text not null,
  why text not null,
  demand int not null check (demand between 1 and 5),
  prerequisites text[] not null default '{}'
);

-- Who may sign in. The owner comes from OWNER_EMAIL and is never stored here.
create table invites (
  email text primary key check (email = lower(email)),
  added_at timestamptz not null default now()
);

create table users (
  id uuid primary key default gen_random_uuid(),
  email text not null unique check (email = lower(email)),
  name text,
  image text,
  placement_done_at timestamptz,
  created_at timestamptz not null default now()
);

create table items (
  id bigint generated always as identity primary key,
  url text not null unique,
  source text not null,
  title text not null,
  summary text not null default '',
  published_at timestamptz not null,
  fetched_at timestamptz not null default now(),
  embedding vector(384),
  duplicate_of bigint references items(id) on delete set null,
  score int,
  topic_id text references topics(id),
  used_in bigint
);
create index items_recent on items (published_at desc);

create table issues (
  id bigint generated always as identity primary key,
  kind text not null check (kind in ('news', 'lesson')),
  slug text not null unique,
  title text not null,
  dek text not null,
  body_md text not null,
  topic_id text references topics(id),
  reading_minutes int not null,
  status text not null check (status in ('published', 'rejected')),
  eval jsonb,
  run_id bigint,
  is_sample boolean not null default false,
  embedding vector(384),
  published_at timestamptz not null default now()
);
create index issues_published on issues (status, published_at desc);
alter table items add constraint items_used_in foreign key (used_in) references issues(id) on delete set null;

create table issue_sources (
  issue_id bigint not null references issues(id) on delete cascade,
  n int not null,
  title text not null,
  url text not null,
  primary key (issue_id, n)
);

create table related_issues (
  issue_id bigint not null references issues(id) on delete cascade,
  related_id bigint not null references issues(id) on delete cascade,
  similarity real not null,
  primary key (issue_id, related_id)
);

-- issue_id is null for the placement quiz.
create table questions (
  id bigint generated always as identity primary key,
  issue_id bigint references issues(id) on delete cascade,
  topic_id text not null references topics(id),
  position int not null,
  kind text not null check (kind in ('choice', 'open')),
  prompt text not null,
  options jsonb,
  correct_index int,
  model_answer text,
  explanation text not null,
  check (
    (kind = 'choice' and options is not null and correct_index is not null
      and jsonb_typeof(options) = 'array'
      and correct_index >= 0 and correct_index < jsonb_array_length(options))
    or (kind = 'open' and model_answer is not null)
  )
);
create unique index questions_order on questions (coalesce(issue_id, 0), position);

create table attempts (
  id bigint generated always as identity primary key,
  user_id uuid not null references users(id) on delete cascade,
  question_id bigint not null references questions(id) on delete cascade,
  context text not null check (context in ('quiz', 'review', 'placement')),
  answer text not null,
  score real not null check (score between 0 and 1),
  feedback text,
  created_at timestamptz not null default now()
);
-- A quiz or placement question counts once. Reviews can repeat.
create unique index attempts_once on attempts (user_id, question_id, context) where context <> 'review';
create index attempts_by_user on attempts (user_id, created_at);

create table reviews (
  user_id uuid not null references users(id) on delete cascade,
  question_id bigint not null references questions(id) on delete cascade,
  due_at timestamptz not null,
  interval_days int not null,
  primary key (user_id, question_id)
);

create table reads (
  user_id uuid not null references users(id) on delete cascade,
  issue_id bigint not null references issues(id) on delete cascade,
  read_at timestamptz not null default now(),
  primary key (user_id, issue_id)
);

create table mastery (
  user_id uuid not null references users(id) on delete cascade,
  topic_id text not null references topics(id) on delete cascade,
  score real not null check (score between 0 and 1),
  updated_at timestamptz not null default now(),
  primary key (user_id, topic_id)
);

create table runs (
  id bigint generated always as identity primary key,
  kind text not null,
  status text not null default 'running' check (status in ('running', 'published', 'skipped', 'rejected', 'failed')),
  note text,
  issue_id bigint references issues(id) on delete set null,
  started_at timestamptz not null default now(),
  finished_at timestamptz
);
alter table issues add constraint issues_run foreign key (run_id) references runs(id) on delete set null;

-- One row per model or tool call. run_id is null for quiz grading in the web app.
create table spans (
  id bigint generated always as identity primary key,
  run_id bigint references runs(id) on delete cascade,
  step text not null,
  model text,
  input_tokens int not null default 0,
  output_tokens int not null default 0,
  cost_usd numeric(10, 6) not null default 0,
  duration_ms int not null,
  input text,
  output text,
  error text,
  created_at timestamptz not null default now()
);
create index spans_by_run on spans (run_id, id);
create index spans_by_time on spans (created_at);

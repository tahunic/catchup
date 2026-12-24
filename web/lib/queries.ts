import "server-only";
import { db } from "./db";
import type { Answered } from "./answers";
import type { Context } from "./learning";

const TIMEZONE = process.env.APP_TIMEZONE || "Europe/Sarajevo";

export type Topic = {
  id: string;
  stage: string;
  title: string;
  summary: string;
  why: string;
  demand: number;
  prerequisites: string[];
  score: number | null;
  /** The course lesson for the topic, or the latest weekly one if there is no course lesson. */
  lesson_slug: string | null;
  lesson_title: string | null;
  lesson_dek: string | null;
  lesson_minutes: number | null;
  lesson_read: boolean;
};

export type IssueRow = {
  id: number;
  kind: "news" | "lesson";
  slug: string;
  title: string;
  dek: string;
  reading_minutes: number;
  published_at: Date;
  is_sample: boolean;
  read_at: Date | null;
  answered: number;
  questions: number;
  score: number | null;
};

export type QuizQuestion = {
  id: number;
  kind: "choice" | "open";
  prompt: string;
  options: string[] | null;
  topic: string;
  /** Present when it was already answered, so a quiz can be continued later. */
  answered: { answer: string; result: Answered } | null;
};

export const formatDate = (date: Date) =>
  new Intl.DateTimeFormat("en-GB", {
    weekday: "short",
    day: "numeric",
    month: "short",
    timeZone: TIMEZONE,
  }).format(date);

export async function getTopics(userId: string): Promise<Topic[]> {
  return db()<Topic[]>`
    select t.id, t.stage, t.title, t.summary, t.why, t.demand, t.prerequisites, m.score,
           l.slug as lesson_slug, l.title as lesson_title, l.dek as lesson_dek,
           l.reading_minutes as lesson_minutes, coalesce(l.read, false) as lesson_read
    from topics t
    left join mastery m on m.topic_id = t.id and m.user_id = ${userId}
    left join lateral (
      select i.slug, i.title, i.dek, i.reading_minutes,
             exists (select 1 from reads r where r.issue_id = i.id and r.user_id = ${userId}) as read
      from issues i
      where i.topic_id = t.id and i.kind = 'lesson' and i.status = 'published'
      order by i.in_course desc, i.published_at desc limit 1
    ) l on true
    order by t.position`;
}

export async function getIssues(userId: string): Promise<IssueRow[]> {
  return db()<IssueRow[]>`
    select i.id, i.kind, i.slug, i.title, i.dek, i.reading_minutes, i.published_at, i.is_sample,
           r.read_at, q.questions, q.answered, q.score
    from issues i
    left join reads r on r.issue_id = i.id and r.user_id = ${userId}
    left join lateral (
      select count(*)::int as questions, count(a.id)::int as answered, avg(a.score) as score
      from questions q
      left join attempts a on a.question_id = q.id and a.user_id = ${userId}
        and a.context = 'quiz'
      where q.issue_id = i.id
    ) q on true
    where i.status = 'published' and not i.in_course
    order by i.published_at desc
    limit 100`;
}

export async function getIssue(slug: string) {
  const sql = db();
  const [issue] = await sql`
    select i.*, t.title as topic from issues i left join topics t on t.id = i.topic_id
    where i.slug = ${slug} and i.status = 'published'`;
  if (!issue) return null;
  const [sources, related] = await Promise.all([
    sql<{ n: number; title: string; url: string }[]>`
      select n, title, url from issue_sources where issue_id = ${issue.id} order by n`,
    sql<{ slug: string; title: string }[]>`
      select i.slug, i.title from related_issues r join issues i on i.id = r.related_id
      where r.issue_id = ${issue.id} order by r.similarity desc`,
  ]);
  return { ...issue, sources, related } as unknown as {
    id: number;
    kind: "news" | "lesson";
    title: string;
    dek: string;
    body_md: string;
    topic: string | null;
    reading_minutes: number;
    published_at: Date;
    is_sample: boolean;
    in_course: boolean;
    sources: { n: number; title: string; url: string }[];
    related: { slug: string; title: string }[];
  };
}

/** Questions without their answers. The key is only sent after an answer has been saved. */
export async function getQuestions(
  userId: string,
  context: Context,
  issueId: number | null = null,
): Promise<QuizQuestion[]> {
  const sql = db();
  const scope =
    context === "review"
      ? sql`exists (select 1 from reviews r where r.question_id = q.id
                    and r.user_id = ${userId} and r.due_at <= now())`
      : sql`q.issue_id is not distinct from ${issueId}`;
  const rows = await sql`
    select q.*, t.title as topic, a.answer, a.score, a.feedback
    from questions q
    join topics t on t.id = q.topic_id
    left join attempts a on a.question_id = q.id and a.user_id = ${userId}
      and a.context = ${context} and a.context <> 'review'
    where ${scope}
    order by q.issue_id, q.position limit 30`;
  return rows.map((q) => ({
    id: q.id,
    kind: q.kind,
    prompt: q.prompt,
    options: q.options,
    topic: q.topic,
    answered:
      q.answer === null
        ? null
        : {
            answer: q.answer,
            result: {
              status: "graded",
              score: q.score,
              correctIndex: q.correct_index,
              modelAnswer: q.model_answer,
              explanation: q.explanation,
              feedback: q.feedback,
            },
          },
  }));
}

export async function getReviewCounts(userId: string) {
  const [row] = await db()<{ due: number; waiting: number; next: Date | null }[]>`
    select count(*) filter (where due_at <= now())::int as due,
           count(*) filter (where due_at > now())::int as waiting,
           min(due_at) filter (where due_at > now()) as next
    from reviews where user_id = ${userId}`;
  return row!;
}

/** Issues read per week, starting with the current one. Weeks begin on Monday, local time. */
export async function getWeeks(userId: string, weeks: number): Promise<number[]> {
  const rows = await db()<{ n: number }[]>`
    with this_week as (select date_trunc('week', now() at time zone ${TIMEZONE}) as monday)
    select (select count(*)::int from reads where user_id = ${userId}
              and date_trunc('week', read_at at time zone ${TIMEZONE})
                  = monday - make_interval(weeks => ago)) as n
    from this_week, generate_series(0, ${weeks - 1}::int) as ago order by ago`;
  return rows.map((r) => r.n);
}

export async function getTotals(userId: string) {
  const [row] = await db()<{ answers: number; accuracy: number | null; reads: number }[]>`
    select count(*)::int as answers, avg(score) as accuracy,
           (select count(*)::int from reads where user_id = ${userId}) as reads
    from attempts where user_id = ${userId} and context <> 'placement'`;
  return row!;
}

import "server-only";
import { db } from "./db";
import { gradeOpen } from "./grading";
import { type Context, nextMastery, nextReview } from "./learning";

export type Result = {
  score: number;
  correctIndex: number | null;
  modelAnswer: string | null;
  explanation: string;
  feedback: string | null;
};
export type Answered =
  | ({ status: "graded" } & Result)
  | { status: "self-grade"; modelAnswer: string; explanation: string };

export type Submission = {
  questionId: number;
  context: Context;
  /** An option's index, "-1" for "I don't know", or the written answer. */
  answer: string;
  /** Set when the learner grades their own written answer. */
  selfScore?: number;
};

const MAX_ANSWER = 2000;

export class AnswerError extends Error {}

export async function recordAnswer(userId: string, input: Submission): Promise<Answered> {
  const { questionId, context } = input;
  const answer = input.answer.trim().slice(0, MAX_ANSWER);
  if (!answer) throw new AnswerError("Write an answer first.");
  const sql = db();

  const [q] = await sql`
    select q.*, r.interval_days, r.due_at <= now() as due,
           a.score as earlier_score, a.feedback as earlier_feedback
    from questions q
    left join issues i on i.id = q.issue_id
    left join reviews r on r.question_id = q.id and r.user_id = ${userId}
    left join attempts a on a.question_id = q.id and a.user_id = ${userId}
      and a.context = ${context} and a.context <> 'review'
    where q.id = ${questionId} and (q.issue_id is null or i.status = 'published')`;
  const allowed =
    q &&
    (context === "placement" ? q.issue_id === null : q.issue_id !== null) &&
    (context !== "review" || q.due);
  if (!allowed) throw new AnswerError("This question is not open right now.");

  const result = (score: number, feedback: string | null): Answered => ({
    status: "graded",
    score,
    feedback,
    correctIndex: q.correct_index,
    modelAnswer: q.model_answer,
    explanation: q.explanation,
  });
  // The first answer counts. Sending another one shows the same result again.
  if (q.earlier_score !== null) return result(q.earlier_score, q.earlier_feedback);

  let score: number;
  let feedback: string | null = null;
  if (q.kind === "choice") {
    score = Number(answer) === q.correct_index ? 1 : 0;
  } else if (input.selfScore !== undefined) {
    if (![0, 0.5, 1].includes(input.selfScore)) throw new AnswerError("Pick one of the grades.");
    score = input.selfScore;
  } else {
    const grade = await gradeOpen(q as never, answer);
    if (!grade) {
      return { status: "self-grade", modelAnswer: q.model_answer, explanation: q.explanation };
    }
    ({ score, feedback } = grade);
  }

  return sql.begin(async (tx) => {
    // One answer at a time per user. Two quick clicks must not count twice.
    const [user] = await tx`select id from users where id = ${userId} for update`;
    if (!user) throw new AnswerError("Sign in again.");
    if (context === "review") {
      const [due] = await tx`
        select 1 from reviews
        where user_id = ${userId} and question_id = ${questionId} and due_at <= now()`;
      if (!due) return result(score, feedback);
    }
    const [saved] = await tx`
      insert into attempts (user_id, question_id, context, answer, score, feedback)
      values (${userId}, ${questionId}, ${context}, ${answer}, ${score}, ${feedback})
      on conflict (user_id, question_id, context) where context <> 'review' do nothing
      returning id`;
    if (!saved) {
      const [first] = await tx`
        select score, feedback from attempts
        where user_id = ${userId} and question_id = ${questionId} and context = ${context}`;
      return result(first!.score, first!.feedback);
    }

    const [known] = await tx`
      select score from mastery where user_id = ${userId} and topic_id = ${q.topic_id}`;
    const mastery = nextMastery(known?.score ?? null, score, context);
    await tx`
      insert into mastery (user_id, topic_id, score) values (${userId}, ${q.topic_id}, ${mastery})
      on conflict (user_id, topic_id) do update set score = excluded.score, updated_at = now()`;

    const days = nextReview(q.interval_days, score, context);
    if (days !== null) {
      await tx`
        insert into reviews (user_id, question_id, due_at, interval_days)
        values (${userId}, ${questionId}, now() + make_interval(days => ${days}), ${days})
        on conflict (user_id, question_id) do update
          set due_at = excluded.due_at, interval_days = excluded.interval_days`;
    } else if (context === "review") {
      await tx`delete from reviews where user_id = ${userId} and question_id = ${questionId}`;
    }

    if (context === "placement") {
      await tx`
        update users set placement_done_at = now()
        where id = ${userId} and placement_done_at is null and not exists (
          select 1 from questions q where q.issue_id is null and not exists (
            select 1 from attempts a where a.question_id = q.id and a.user_id = ${userId}
              and a.context = 'placement'))`;
    }
    return result(score, feedback);
  });
}

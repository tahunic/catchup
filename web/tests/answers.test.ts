import { afterAll, beforeEach, expect, test } from "vitest";

// Uses the database that the pipeline tests create and seed. Run those first.
process.env.DATABASE_URL =
  process.env.TEST_DATABASE_URL ?? "postgres://catchup:catchup@localhost:5432/catchup_test";
process.env.ANTHROPIC_API_KEY = "";
if (!new URL(process.env.DATABASE_URL).pathname.includes("test")) {
  throw new Error("Refusing to run against a database that is not named test");
}

const { recordAnswer } = await import("@/lib/answers");
const { getQuestions, getReviewCounts } = await import("@/lib/queries");
const { isAllowed } = await import("@/lib/auth");
const { db } = await import("@/lib/db");
const sql = db();

let userId: string;
let choice: { id: number; correct_index: number; topic_id: string; issue_id: number };
let open: { id: number };

beforeEach(async () => {
  await sql`delete from users`;
  [{ id: userId }] = (await sql`insert into users (email) values ('a@b.co') returning id`) as any;
  [choice] = (await sql`select * from questions where issue_id is not null and kind = 'choice'
                        order by id limit 1`) as any;
  [open] = (await sql`select * from questions where kind = 'open' order by id limit 1`) as any;
});
afterAll(() => sql.end());

const wrong = () => String((choice.correct_index + 1) % 4);
const send = (questionId: number, answer: string, context = "quiz", selfScore?: number) =>
  recordAnswer(userId, { questionId, answer, context: context as never, selfScore });

test("a missed question is scheduled, a second try does not change the result", async () => {
  expect(await send(choice.id, wrong())).toMatchObject({ score: 0 });
  expect(await send(choice.id, String(choice.correct_index))).toMatchObject({ score: 0 });
  expect(await getReviewCounts(userId)).toMatchObject({ due: 0, waiting: 1 });
});

test("two clicks at once count once", async () => {
  const good = String(choice.correct_index);
  await Promise.all([send(choice.id, good), send(choice.id, good), send(choice.id, good)]);
  const [m] = await sql`select score from mastery where user_id = ${userId}`;
  expect(m!.score).toBeCloseTo(0.3);
});

test("reviews only accept questions that are due", async () => {
  await send(choice.id, wrong());
  await expect(send(choice.id, "0", "review")).rejects.toThrow("not open");
  await sql`update reviews set due_at = now() - interval '1 minute'`;
  expect(await getQuestions(userId, "review")).toHaveLength(1);
  await send(choice.id, String(choice.correct_index), "review");
  const [r] = await sql`select interval_days from reviews where user_id = ${userId}`;
  expect(r!.interval_days).toBe(5);
});

test("answers are not sent before a question is answered", async () => {
  const before = await getQuestions(userId, "quiz", choice.issue_id);
  expect(JSON.stringify(before)).not.toMatch(/correct|explanation|modelAnswer/);
  await send(choice.id, wrong());
  const after = await getQuestions(userId, "quiz", choice.issue_id);
  expect(after.filter((q) => q.answered)).toHaveLength(1);
});

test("without an API key the learner grades a written answer", async () => {
  expect(await send(open.id, "My answer")).toMatchObject({ status: "self-grade" });
  expect((await sql`select 1 from attempts`).length).toBe(0);
  await expect(send(open.id, "My answer", "quiz", 7)).rejects.toThrow("Pick one");
  expect(await send(open.id, "My answer", "quiz", 0.5)).toMatchObject({ score: 0.5 });
});

test("rejected issues and the wrong context are refused", async () => {
  await expect(send(choice.id, "0", "placement")).rejects.toThrow("not open");
  await sql`update issues set status = 'rejected' where id = ${choice.issue_id}`;
  await expect(send(choice.id, "0")).rejects.toThrow("not open");
  await sql`update issues set status = 'published' where id = ${choice.issue_id}`;
});

test("placement finishes after its last question", async () => {
  const questions = await getQuestions(userId, "placement");
  const done = async () =>
    (await sql`select placement_done_at from users where id = ${userId}`)[0]!.placement_done_at;
  for (const q of questions.slice(0, -1)) await send(q.id, "-1", "placement");
  expect(await done()).toBeNull();
  await send(questions.at(-1)!.id, "-1", "placement");
  expect(await done()).not.toBeNull();
});

test("only the owner and invited people are allowed", async () => {
  process.env.OWNER_EMAIL = "Owner@Example.com";
  await sql`insert into invites values ('friend@example.com') on conflict do nothing`;
  expect(await isAllowed("owner@example.com")).toBe(true);
  expect(await isAllowed("friend@example.com")).toBe(true);
  expect(await isAllowed("stranger@example.com")).toBe(false);
  await sql`delete from invites`;
});

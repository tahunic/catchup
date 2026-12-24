/** The learning rules. Plain functions, so they are easy to test and to tune. */

export const PASS = 0.6;
export const SOLID = 0.75;
const STEP = 0.3;
const FIRST_REVIEW_DAYS = 2;
const LAST_REVIEW_DAYS = 30;

export type Context = "quiz" | "review" | "placement";
export type Level = "unseen" | "learning" | "solid";

/**
 * Each answer moves mastery part of the way towards its score, so recent answers count most.
 * From nothing it takes four good answers to become solid. One bad answer is not a disaster.
 */
export function nextMastery(current: number | null, score: number, context: Context): number {
  if (context === "placement") return current ?? (score >= PASS ? 0.5 : 0.1);
  const from = current ?? 0;
  return Math.min(1, Math.max(0, from + STEP * (score - from)));
}

export function level(score: number | null): Level {
  if (score === null) return "unseen";
  return score >= SOLID ? "solid" : "learning";
}

/**
 * Days until a question comes back, or null when it does not need to.
 * Missed questions return after 2, 5, 13 and 33 days, and restart if missed again.
 */
export function nextReview(
  interval: number | null,
  score: number,
  context: Context,
): number | null {
  if (context === "placement") return null;
  if (score < PASS) return FIRST_REVIEW_DAYS;
  if (interval === null || interval > LAST_REVIEW_DAYS) return null;
  return Math.round(interval * 2.5);
}

type CourseTopic = {
  id: string;
  demand: number;
  prerequisites: string[];
  score: number | null;
  lesson_slug: string | null;
  lesson_read: boolean;
};

/**
 * The course lesson to read next, or null when none is left. Topics you know well are skipped.
 * Topics you are ready for come first, then the ones employers want most and you know least.
 * `topics` must be in map order. The same rule picks the Sunday topic in pipeline/lesson.py.
 */
export function nextLesson<T extends CourseTopic>(topics: T[]): T | null {
  const ready = new Set(topics.filter((t) => t.lesson_read || (t.score ?? 0) >= 0.5).map((t) => t.id));
  const blocked = (t: T) => (t.prerequisites.every((p) => ready.has(p)) ? 0 : 1);
  const value = (t: T) => t.demand * (1 - (t.score ?? 0));
  const left = topics.filter((t) => t.lesson_slug && !t.lesson_read && level(t.score) !== "solid");
  // Array sort is stable, so ties keep map order.
  return left.sort((a, b) => blocked(a) - blocked(b) || value(b) - value(a))[0] ?? null;
}

/** Share of the map that is solid, weighted by how often employers ask for each topic. */
export function readiness(topics: { demand: number; score: number | null }[]): number {
  const total = topics.reduce((sum, t) => sum + t.demand, 0);
  const done = topics.reduce((sum, t) => sum + t.demand * Math.min(1, (t.score ?? 0) / SOLID), 0);
  return total ? Math.round((100 * done) / total) : 0;
}

export const WEEKLY_GOAL = 2;

/**
 * Weeks in a row with at least two issues read. `perWeek` starts with the current week, which
 * can add to the streak but cannot break it while it is still going.
 */
export function weekStreak(perWeek: number[]): number {
  const [current = 0, ...past] = perWeek;
  const missed = past.findIndex((n) => n < WEEKLY_GOAL);
  return (missed === -1 ? past.length : missed) + (current >= WEEKLY_GOAL ? 1 : 0);
}

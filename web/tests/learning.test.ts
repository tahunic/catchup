import { describe, expect, test } from "vitest";
import { linkCitations } from "@/lib/citations";
import { level, nextMastery, nextReview, readiness, weekStreak } from "@/lib/learning";

describe("mastery", () => {
  test("four good answers in a row make a topic solid", () => {
    let score: number | null = null;
    const levels = [];
    for (let i = 0; i < 4; i++) {
      score = nextMastery(score, 1, "quiz");
      levels.push(level(score));
    }
    expect(levels).toEqual(["learning", "learning", "learning", "solid"]);
  });
  test("placement sets a start but never overwrites progress", () => {
    expect(nextMastery(null, 1, "placement")).toBe(0.5);
    expect(nextMastery(null, 0, "placement")).toBe(0.1);
    expect(nextMastery(0.8, 0, "placement")).toBe(0.8);
  });
});

test("missed questions return after 2, 5, 13 and 33 days, then stop", () => {
  const days = [nextReview(null, 0, "quiz")];
  while (days.at(-1) !== null) days.push(nextReview(days.at(-1)!, 1, "review"));
  expect(days).toEqual([2, 5, 13, 33, null]);
  expect(nextReview(13, 0, "review")).toBe(2);
  expect(nextReview(null, 1, "quiz")).toBeNull();
  expect(nextReview(null, 0, "placement")).toBeNull();
});

test("readiness weighs topics by demand and reaches 100 when all are solid", () => {
  expect(readiness([{ demand: 5, score: 0.75 }, { demand: 2, score: 0.9 }])).toBe(100);
  expect(readiness([{ demand: 4, score: 0.75 }, { demand: 1, score: null }])).toBe(80);
  expect(readiness([])).toBe(0);
});

test("the current week can extend a streak but not break it", () => {
  expect(weekStreak([0, 2, 3, 1, 2])).toBe(2);
  expect(weekStreak([2, 2, 3, 1])).toBe(3);
  expect(weekStreak([2, 0, 3])).toBe(1);
  expect(weekStreak([])).toBe(0);
});

test("citations become links, except in code and existing links", () => {
  expect(linkCitations("Fact. [1][2]")).toBe("Fact. [\\[1\\]](#source-1)[\\[2\\]](#source-2)");
  expect(linkCitations("`rows[1]` and [3](https://a.com)")).toBe("`rows[1]` and [3](https://a.com)");
  expect(linkCitations("```\nrows[1]\n```")).toBe("```\nrows[1]\n```");
});

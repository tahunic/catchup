import type { Metadata } from "next";
import Link from "next/link";
import { Shell } from "@/components/shell";
import { requireUser } from "@/lib/auth";
import { level, readiness, WEEKLY_GOAL, weekStreak } from "@/lib/learning";
import { getReviewCounts, getTopics, getTotals, getWeeks } from "@/lib/queries";

export const metadata: Metadata = { title: "Stats" };

const SHOWN = 12;

export default async function Stats() {
  const user = await requireUser();
  const [topics, weeks, totals, reviews] = await Promise.all([
    getTopics(user.id),
    getWeeks(user.id, 104),
    getTotals(user.id),
    getReviewCounts(user.id),
  ]);
  const streak = weekStreak(weeks);
  const weak = topics
    .filter((t) => level(t.score) === "learning")
    .sort((a, b) => a.score! * 10 - a.demand - (b.score! * 10 - b.demand))
    .slice(0, 5);
  const recent = weeks.slice(0, SHOWN);
  const top = Math.max(3, ...recent);

  return (
    <Shell user={user}>
      <section>
        <h1>{user.name ?? user.email.split("@")[0]}</h1>
        <p className="lead">
          {readiness(topics)}% of the way to a solid map, counting topics that employers ask for
          more often as worth more.
        </p>
      </section>

      <dl className="facts">
        <div>
          <dt>Quiz accuracy</dt>
          <dd>{totals.accuracy === null ? "None yet" : `${Math.round(totals.accuracy * 100)}%`}</dd>
        </div>
        <div>
          <dt>Issues read</dt>
          <dd>{totals.reads}</dd>
        </div>
        <div>
          <dt>Questions answered</dt>
          <dd>{totals.answers}</dd>
        </div>
        <div>
          <dt>Streak</dt>
          <dd>
            {streak} {streak === 1 ? "week" : "weeks"}
          </dd>
        </div>
        <div>
          <dt>Waiting to be repeated</dt>
          <dd>{reviews.due + reviews.waiting}</dd>
        </div>
      </dl>

      <section>
        <h2>Issues read per week</h2>
        <p className="soft">
          Two a week keeps the streak going. {weeks[0]! >= WEEKLY_GOAL
            ? "You are there for this week."
            : `${WEEKLY_GOAL - weeks[0]!} to go this week.`}
        </p>
        <ol className="weeks" aria-label="Issues read per week, oldest first">
          {recent
            .map((n, ago) => (
              <li key={ago} className={n >= WEEKLY_GOAL ? "met" : ""}>
                {n > 0 && n}
                <span style={{ height: `${(n / top) * 80}%` }} />
                <small className="soft">{ago === 0 ? "Now" : ago % 4 === 0 ? `-${ago}w` : "\u00a0"}</small>
              </li>
            ))
            .reverse()}
        </ol>
      </section>

      <section>
        <h2>Weak spots</h2>
        {weak.length ? (
          <ul className="rows">
            {weak.map((t) => (
              <li key={t.id} className="topic">
                <div>
                  <h3>
                    <Link href={`/map#${t.id}`}>{t.title}</Link>
                  </h3>
                  <p className="soft">{t.why}</p>
                </div>
                <div className="small">
                  {Math.round(t.score! * 100)}%
                  <div className="meter" aria-hidden="true">
                    <span style={{ width: `${t.score! * 100}%` }} />
                  </div>
                </div>
              </li>
            ))}
          </ul>
        ) : (
          <p className="soft">
            Answer a few questions first. <Link href="/placement">The placement quiz</Link> is the
            quickest way.
          </p>
        )}
      </section>
    </Shell>
  );
}

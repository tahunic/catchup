import Link from "next/link";
import { GapChart } from "@/components/gap-chart";
import { Shell } from "@/components/shell";
import { requireUser } from "@/lib/auth";
import { level, nextLesson } from "@/lib/learning";
import {
  formatDate,
  getIssues,
  getReviewCounts,
  getTopics,
  type IssueRow,
} from "@/lib/queries";

export default async function Today() {
  const user = await requireUser();
  const [topics, issues, reviews] = await Promise.all([
    getTopics(user.id),
    getIssues(user.id),
    getReviewCounts(user.id),
  ]);
  const solid = topics.filter((t) => level(t.score) === "solid").length;
  const learning = topics.filter((t) => level(t.score) === "learning").length;
  const next = issues.find((i) => !i.read_at);
  const lesson = nextLesson(topics);
  const course = topics.filter((t) => t.lesson_slug);
  const courseRead = course.filter((t) => t.lesson_read).length;

  return (
    <Shell user={user}>
      <section>
        <h1>
          {solid} of {topics.length} topics solid
        </h1>
        <p className="lead">
          {learning
            ? `${learning} in progress and ${topics.length - solid - learning} not started.`
            : "Each bar is a topic that AI engineer roles ask about."}
        </p>
        <GapChart topics={topics} />
      </section>

      {!user.placementDone ? (
        <section className="next">
          <h2>Find your starting point</h2>
          <p>
            Twelve questions, about five minutes. What you already know gets marked, so lessons
            start where you need them.
          </p>
          <div className="actions">
            <Link className="button" href="/placement">
              Take the placement quiz
            </Link>
          </div>
        </section>
      ) : reviews.due ? (
        <section className="next due">
          <h2>
            {reviews.due === 1 ? "1 question is" : `${reviews.due} questions are`} ready to repeat
          </h2>
          <p>You missed {reviews.due === 1 ? "it" : "these"} before. Now is the best time to try again.</p>
          <div className="actions">
            <Link className="button" href="/review">
              Start the review
            </Link>
          </div>
        </section>
      ) : next ? (
        <section className="next">
          <h2>{next.title}</h2>
          <p>{next.dek}</p>
          <div className="actions">
            <Link className="button" href={`/issues/${next.slug}`}>
              Read it, {next.reading_minutes} min
            </Link>
          </div>
        </section>
      ) : lesson ? (
        <section className="next">
          <p className="soft small">
            Next in the course, {courseRead} of {course.length} lessons read
          </p>
          <h2>{lesson.lesson_title}</h2>
          <p>{lesson.lesson_dek}</p>
          <div className="actions">
            <Link className="button" href={`/issues/${lesson.lesson_slug}`}>
              Read it, {lesson.lesson_minutes} min
            </Link>
            <Link href="/map">See the whole course</Link>
          </div>
        </section>
      ) : (
        <section className="next">
          <h2>You are up to date</h2>
          <p>
            You have read the course lessons you need. News comes on Tuesday and Friday, and a new
            lesson on Sunday.
          </p>
        </section>
      )}

      <section>
        <h2>All issues</h2>
        {issues.length ? (
          <ul className="rows">
            {issues.map((issue) => (
              <Issue key={issue.id} issue={issue} />
            ))}
          </ul>
        ) : (
          <p className="soft">Nothing yet. Run the pipeline to publish the first one.</p>
        )}
      </section>
    </Shell>
  );
}

function Issue({ issue }: { issue: IssueRow }) {
  const kind = `${issue.is_sample ? "Sample " : ""}${issue.kind === "news" ? "news" : "lesson"}`;
  const finished = issue.answered > 0 && issue.answered === issue.questions;
  return (
    <li className={`issue${issue.read_at ? " read" : ""}`}>
      <span className="when soft">{formatDate(issue.published_at)}</span>
      <div className="what">
        <h3>
          <Link href={`/issues/${issue.slug}`}>{issue.title}</Link>
        </h3>
        <p className="soft small">
          {kind[0]!.toUpperCase() + kind.slice(1)}, {issue.reading_minutes} min
        </p>
      </div>
      <span className="state">
        {finished ? (
          `Quiz ${Math.round((issue.score ?? 0) * 100)}%`
        ) : issue.answered ? (
          `${issue.answered} of ${issue.questions} answered`
        ) : issue.read_at ? (
          "Read"
        ) : (
          <span className="unread">Not read</span>
        )}
      </span>
    </li>
  );
}

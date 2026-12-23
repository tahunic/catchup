import type { Metadata } from "next";
import { Quiz } from "@/components/quiz";
import { Shell } from "@/components/shell";
import { requireUser } from "@/lib/auth";
import { formatDate, getQuestions, getReviewCounts } from "@/lib/queries";
import { ReviewSession } from "./session";

export const metadata: Metadata = { title: "Review" };

export default async function Review() {
  const user = await requireUser();
  const [questions, counts] = await Promise.all([
    getQuestions(user.id, "review"),
    getReviewCounts(user.id),
  ]);
  return (
    <Shell user={user}>
      <section className="article">
        <h1>Review</h1>
        <p className="lead">
          Questions you missed come back after 2, 5, 13 and 33 days. Get one right each time and it
          stops coming.
        </p>
      </section>
      <ReviewSession
        quiz={questions.length > 0 && <Quiz questions={questions} context="review" />}
        empty={
          <section className="quiz">
            <h2>Nothing to repeat today</h2>
            <p className="soft">
              {counts.next
                ? `${counts.waiting === 1 ? "1 question is" : `${counts.waiting} questions are`} waiting. The next one is due ${formatDate(counts.next)}.`
                : "Questions you miss in a quiz will show up here."}
            </p>
          </section>
        }
      />
    </Shell>
  );
}

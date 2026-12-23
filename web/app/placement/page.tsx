import type { Metadata } from "next";
import { skipPlacement } from "@/app/actions";
import { Quiz } from "@/components/quiz";
import { Shell } from "@/components/shell";
import { requireUser } from "@/lib/auth";
import { getQuestions } from "@/lib/queries";

export const metadata: Metadata = { title: "Placement quiz" };

export default async function Placement() {
  const user = await requireUser();
  const questions = await getQuestions(user.id, "placement");
  return (
    <Shell user={user}>
      <section className="article">
        <h1>Find your starting point</h1>
        <p className="lead">
          Do not guess. "I don't know" is the most useful answer here, because it puts the topic on
          your list.
        </p>
      </section>
      <Quiz questions={questions} context="placement" />
      {!user.placementDone && (
        <form action={skipPlacement} className="article">
          <button className="link">Skip this and start from zero</button>
        </form>
      )}
    </Shell>
  );
}

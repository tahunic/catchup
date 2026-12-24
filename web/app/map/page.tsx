import type { Metadata } from "next";
import Link from "next/link";
import { Shell } from "@/components/shell";
import { requireUser } from "@/lib/auth";
import { level } from "@/lib/learning";
import { getTopics, type Topic } from "@/lib/queries";

export const metadata: Metadata = { title: "Map" };

const DEMAND = ["", "Rarely asked for", "Sometimes asked for", "Often asked for", "Very often asked for", "Asked for almost everywhere"];

export default async function MapPage() {
  const user = await requireUser();
  const topics = await getTopics(user.id);
  const stages = [...new Set(topics.map((t) => t.stage))];
  return (
    <Shell user={user}>
      <section>
        <h1>What you have missed, in the order to learn it</h1>
        <p className="lead">
          Every topic has a lesson you can read now, in any order. Quiz answers move the bars.
        </p>
      </section>
      {stages.map((stage) => (
        <section key={stage}>
          <h2>{stage}</h2>
          <ul className="rows">
            {topics
              .filter((t) => t.stage === stage)
              .map((t) => (
                <TopicRow key={t.id} topic={t} />
              ))}
          </ul>
        </section>
      ))}
    </Shell>
  );
}

function TopicRow({ topic }: { topic: Topic }) {
  const now = level(topic.score);
  const percent = Math.round((topic.score ?? 0) * 100);
  return (
    <li className="topic" id={topic.id}>
      <div>
        <h3>{topic.title}</h3>
        <p>{topic.summary}</p>
        <p className="soft">{topic.why}</p>
        {topic.lesson_slug && (
          <p>
            <Link href={`/issues/${topic.lesson_slug}`}>{topic.lesson_title}</Link>
            <span className="soft">
              {", "}
              {topic.lesson_read ? "read" : `${topic.lesson_minutes} min`}
            </span>
          </p>
        )}
      </div>
      <div className="small">
        <strong>
          {now === "unseen" ? "Not started" : now === "solid" ? "Solid" : "Learning"}
          {now !== "unseen" && `, ${percent}%`}
        </strong>
        <div className={`meter ${now}`} aria-hidden="true">
          <span style={{ width: `${percent}%` }} />
        </div>
        <span className="soft">{DEMAND[topic.demand]}</span>
      </div>
    </li>
  );
}

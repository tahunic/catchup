import { level } from "@/lib/learning";
import type { Topic } from "@/lib/queries";

const LEVEL_TEXT = { unseen: "not started", learning: "learning", solid: "solid" };

/** One bar per topic. Height shows job demand, fill shows what you know, empty space is the gap. */
export function GapChart({ topics }: { topics: Topic[] }) {
  const stages = [...new Set(topics.map((t) => t.stage))];
  return (
    <div className="gap-chart">
      <ul className="gap-bars" aria-label="Your topics">
        {topics.map((topic) => {
          const label = `${topic.title}: ${LEVEL_TEXT[level(topic.score)]}, demand ${topic.demand} of 5`;
          return (
            <li key={topic.id}>
              <a
                href={`/map#${topic.id}`}
                className={level(topic.score)}
                style={{ height: `${topic.demand * 20}%` }}
                title={label}
                aria-label={label}
              >
                <span style={{ height: `${(topic.score ?? 0) * 100}%` }} />
              </a>
            </li>
          );
        })}
      </ul>
      <ul className="gap-stages" aria-hidden="true">
        {stages.map((stage) => (
          <li key={stage} style={{ flex: topics.filter((t) => t.stage === stage).length }}>
            {stage}
          </li>
        ))}
      </ul>
      <p className="key">
        <span style={{ "--swatch": "var(--solid)" } as never}>Solid</span>
        <span style={{ "--swatch": "var(--learning)" } as never}>Learning</span>
        <span style={{ "--swatch": "var(--gap)" } as never}>Still to learn</span>
        Taller bars are asked for more often in job postings.
      </p>
    </div>
  );
}

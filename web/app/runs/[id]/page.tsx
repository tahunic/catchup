import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Shell } from "@/components/shell";
import { requireOwner } from "@/lib/auth";
import { db } from "@/lib/db";

export const metadata: Metadata = { title: "Run" };

type Problem = { severity: string; where: string; problem: string };

export default async function Run({ params }: { params: Promise<{ id: string }> }) {
  const user = await requireOwner();
  const id = Number((await params).id);
  if (!Number.isSafeInteger(id)) notFound();
  const sql = db();
  const [run] = await sql`
    select r.*, i.eval, i.body_md, i.status as issue_status from runs r
    left join issues i on i.id = r.issue_id where r.id = ${id}`;
  if (!run) notFound();
  const spans = await sql`
    select *, cost_usd::float8 as cost from spans where run_id = ${id} order by id`;
  const problems: Problem[] = run.eval?.problems ?? [];

  return (
    <Shell user={user}>
      <section>
        <h1>
          {run.kind} {run.id}: {run.status}
        </h1>
        {run.note && <p className="lead">{run.note}</p>}
      </section>

      {run.eval && (
        <section>
          <h2>Quality check</h2>
          <p className="soft">
            {run.eval.passed ? "Passed" : "Failed"} on attempt {run.eval.attempts}.
          </p>
          {problems.length > 0 && (
            <ul className="rows">
              {problems.map((p, i) => (
                <li key={i}>
                  <strong>{p.severity}</strong>, {p.where}: {p.problem}
                </li>
              ))}
            </ul>
          )}
          {run.issue_status === "rejected" && (
            <details>
              <summary>Read the rejected draft</summary>
              <pre>{run.body_md}</pre>
            </details>
          )}
        </section>
      )}

      <section>
        <h2>Steps</h2>
        <ul className="rows">
          {spans.map((span) => (
            <li key={span.id}>
              <details>
                <summary>
                  <span>
                    {span.step}
                    {span.error && <span className="unread"> failed</span>}
                    {span.model && (
                      <span className="soft small">
                        {" "}
                        {span.model}, {span.input_tokens.toLocaleString("en")} tokens in,{" "}
                        {span.output_tokens.toLocaleString("en")} out
                      </span>
                    )}
                  </span>
                  <span className="soft small num">
                    {(span.duration_ms / 1000).toFixed(1)}s
                    {span.model && `, $${span.cost.toFixed(4)}`}
                  </span>
                </summary>
                {(["error", "input", "output"] as const).map(
                  (part) =>
                    span[part] && (
                      <div key={part}>
                        <h4>{part[0]!.toUpperCase() + part.slice(1)}</h4>
                        <pre>{span[part]}</pre>
                      </div>
                    ),
                )}
              </details>
            </li>
          ))}
        </ul>
      </section>
    </Shell>
  );
}

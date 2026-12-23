import type { Metadata } from "next";
import Link from "next/link";
import { Shell } from "@/components/shell";
import { requireOwner } from "@/lib/auth";
import { db } from "@/lib/db";
import { formatDate } from "@/lib/queries";

export const metadata: Metadata = { title: "Runs" };

export default async function Runs() {
  const user = await requireOwner();
  const sql = db();
  const [runs, [month]] = await Promise.all([
    sql`
      select r.*, coalesce(sum(s.cost_usd), 0)::float8 as cost, count(s.id)::int as steps
      from runs r left join spans s on s.run_id = r.id
      group by r.id order by r.id desc limit 50`,
    sql`select coalesce(sum(cost_usd), 0)::float8 as spent from spans
        where created_at >= date_trunc('month', now())`,
  ]);
  return (
    <Shell user={user}>
      <section>
        <h1>Runs</h1>
        <p className="lead">
          ${month!.spent.toFixed(2)} spent on AI this month, out of a $
          {Number(process.env.MONTHLY_BUDGET_USD || 5).toFixed(2)} limit.
        </p>
      </section>
      {runs.length ? (
        <div className="table-scroll">
          <table>
            <thead>
              <tr>
                <th>Run</th>
                <th>Result</th>
                <th className="num">Steps</th>
                <th className="num">Cost</th>
              </tr>
            </thead>
            <tbody>
              {runs.map((run) => (
                <tr key={run.id}>
                  <td>
                    <Link href={`/runs/${run.id}`}>
                      {run.kind} {run.id}
                    </Link>
                    <br />
                    <span className="soft small">{formatDate(run.started_at)}</span>
                  </td>
                  <td>
                    <strong>{run.status}</strong>
                    <br />
                    <span className="soft small">{run.note}</span>
                  </td>
                  <td className="num">{run.steps}</td>
                  <td className="num">${run.cost.toFixed(3)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <p className="soft">
          No runs yet. Start one from the pipeline folder with <code>uv run catchup news</code>.
        </p>
      )}
    </Shell>
  );
}

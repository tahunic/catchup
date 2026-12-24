import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import Markdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { Quiz } from "@/components/quiz";
import { Shell } from "@/components/shell";
import { requireUser } from "@/lib/auth";
import { linkCitations } from "@/lib/citations";
import { formatDate, getIssue, getQuestions } from "@/lib/queries";

export const metadata: Metadata = { title: "Issue" };

export default async function IssuePage({ params }: { params: Promise<{ slug: string }> }) {
  const user = await requireUser();
  const issue = await getIssue((await params).slug);
  if (!issue) notFound();
  const questions = await getQuestions(user.id, "quiz", issue.id);

  return (
    <Shell user={user}>
      <article className="article">
        <header>
          <p className="soft">
            {issue.kind === "news" ? "News" : (issue.topic ?? "Lesson")},{" "}
            {issue.in_course ? "course lesson" : formatDate(issue.published_at)},{" "}
            {issue.reading_minutes} min read
          </p>
          <h1>{issue.title}</h1>
          <p className="lead">{issue.dek}</p>
        </header>
        <div className="prose">
          <Markdown
            remarkPlugins={[remarkGfm]}
            components={{
              table: ({ children }) => (
                <div className="table-scroll" tabIndex={0} role="region" aria-label="Table">
                  <table>{children}</table>
                </div>
              ),
              // Published text comes from a model that read the open web, so never load its images.
              img: () => null,
            }}
          >
            {linkCitations(issue.body_md)}
          </Markdown>
        </div>
        <section className="sources">
          <h2>Sources</h2>
          <ol>
            {issue.sources.map((source) => (
              <li key={source.n} id={`source-${source.n}`} value={source.n}>
                <a href={source.url} target="_blank" rel="noreferrer">
                  {source.title}
                </a>
              </li>
            ))}
          </ol>
          {issue.related.length > 0 && (
            <p style={{ marginTop: "1rem" }}>
              Related lessons:{" "}
              {issue.related.map((other, i) => (
                <span key={other.slug}>
                  {i > 0 && ", "}
                  <Link href={`/issues/${other.slug}`}>{other.title}</Link>
                </span>
              ))}
            </p>
          )}
        </section>
      </article>
      {questions.length > 0 && <Quiz questions={questions} context="quiz" issueId={issue.id} />}
    </Shell>
  );
}

"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";
import { markRead, submitAnswer } from "@/app/actions";
import type { Answered } from "@/lib/answers";
import { type Context, PASS } from "@/lib/learning";
import type { QuizQuestion } from "@/lib/queries";

type Graded = Extract<Answered, { status: "graded" }>;
type SelfGrade = Extract<Answered, { status: "self-grade" }>;
type Saved = { answer: string; result: Graded };

const DONT_KNOW = "-1";
const SELF_GRADES = [
  { score: 1, label: "I had the main idea" },
  { score: 0.5, label: "Partly" },
  { score: 0, label: "I missed it" },
];

export function Quiz({
  questions,
  context,
  issueId,
}: {
  questions: QuizQuestion[];
  context: Context;
  issueId?: number;
}) {
  // Keep the first list. Answering a review changes what the server would send next.
  const [list] = useState(questions);
  const [saved, setSaved] = useState<Record<number, Saved>>(() =>
    Object.fromEntries(
      questions.flatMap((q) => (q.answered ? [[q.id, q.answered as Saved]] : [])),
    ),
  );
  const firstOpen = list.findIndex((q) => !q.answered);
  const [index, setIndex] = useState(firstOpen === -1 ? list.length : firstOpen);
  const [started, setStarted] = useState(context !== "quiz" || Object.keys(saved).length > 0);
  const [answer, setAnswer] = useState("");
  const [selfGrade, setSelfGrade] = useState<SelfGrade | null>(null);
  const [error, setError] = useState("");
  const [pending, startTransition] = useTransition();
  const heading = useRef<HTMLElement>(null);
  const moved = useRef(false);
  const router = useRouter();

  useEffect(() => {
    if (moved.current) heading.current?.focus();
    moved.current = true;
  }, [index, started]);

  if (!started) {
    return (
      <section className="quiz">
        <h2>Finished reading?</h2>
        <p className="soft">
          {list.length} questions, about three minutes. Anything you miss comes back in a few days.
        </p>
        <div className="actions">
          <button
            className="button"
            onClick={() => {
              setStarted(true);
              if (issueId) markRead(issueId).catch(() => {});
            }}
          >
            Start the quiz
          </button>
        </div>
      </section>
    );
  }

  const question = list[index];
  if (!question) return <Summary list={list} saved={saved} context={context} heading={heading} />;

  const done = saved[question.id];
  const chosen = done?.answer ?? answer;

  function send(value: string, selfScore?: number) {
    setError("");
    startTransition(async () => {
      try {
        const result = await submitAnswer({
          questionId: question!.id,
          context,
          answer: value,
          selfScore,
        });
        if ("error" in result) setError(result.error);
        else if (result.status === "self-grade") setSelfGrade(result);
        else {
          setSaved((all) => ({ ...all, [question!.id]: { answer: value, result } }));
          setSelfGrade(null);
        }
      } catch {
        setError("Your answer was not saved. Check your connection and try again.");
      }
    });
  }

  function next() {
    setAnswer("");
    setError("");
    setIndex(index + 1);
    if (index + 1 === list.length) router.refresh();
  }

  return (
    <section className="quiz" aria-label="Quiz">
      <p className="count">
        <span>
          Question {index + 1} of {list.length}
        </span>
        <span>{question.topic}</span>
      </p>
      <form
        onSubmit={(event) => {
          event.preventDefault();
          if (answer.trim()) send(answer);
        }}
      >
        {question.kind === "choice" ? (
          <fieldset disabled={!!done || pending}>
            <legend className="prompt" ref={heading as never} tabIndex={-1}>
              {question.prompt}
            </legend>
            <div className="options">
              {question.options!.map((option, i) => {
                const right = done?.result.correctIndex === i;
                const missed = !!done && !right && chosen === String(i);
                return (
                  <label
                    key={option}
                    className={`option${done ? " settled" : ""}${right ? " right" : ""}${missed ? " missed" : ""}`}
                  >
                    <input
                      type="radio"
                      name="option"
                      value={i}
                      checked={chosen === String(i)}
                      onChange={() => setAnswer(String(i))}
                    />
                    <span>{option}</span>
                    {right && <span className="mark">Correct</span>}
                    {missed && <span className="mark">Your answer</span>}
                  </label>
                );
              })}
            </div>
          </fieldset>
        ) : (
          <>
            <label className="prompt" htmlFor="answer" ref={heading as never} tabIndex={-1}>
              {question.prompt}
            </label>
            <textarea
              id="answer"
              maxLength={2000}
              value={chosen === DONT_KNOW ? "" : chosen}
              readOnly={!!done || !!selfGrade || pending}
              onChange={(event) => setAnswer(event.target.value)}
            />
          </>
        )}

        <div aria-live="polite">
          {done && <Verdict result={done.result} />}
          {selfGrade && (
            <div className="verdict">
              <p>
                <strong>One good answer:</strong> {selfGrade.modelAnswer}
              </p>
              <p>{selfGrade.explanation}</p>
              <p>
                <strong>How did yours compare?</strong>
              </p>
            </div>
          )}
          {error && <p className="error">{error}</p>}
        </div>

        <div className="actions">
          {done ? (
            <button type="button" className="button" onClick={next}>
              {index + 1 === list.length ? "See the result" : "Next question"}
            </button>
          ) : selfGrade ? (
            SELF_GRADES.map((grade) => (
              <button
                key={grade.score}
                type="button"
                className="button plain"
                disabled={pending}
                onClick={() => send(answer, grade.score)}
              >
                {grade.label}
              </button>
            ))
          ) : (
            <>
              <button className="button" disabled={pending || !answer.trim()}>
                {pending ? "Checking" : "Check answer"}
              </button>
              {question.kind === "choice" && (
                <button
                  type="button"
                  className="link"
                  disabled={pending}
                  onClick={() => send(DONT_KNOW)}
                >
                  I don't know
                </button>
              )}
            </>
          )}
        </div>
      </form>
    </section>
  );
}

function Verdict({ result }: { result: Graded }) {
  const word = result.score >= 1 ? "Correct." : result.score >= PASS / 2 ? "Partly right." : "Not yet.";
  return (
    <div className={`verdict${result.score < PASS ? " bad" : ""}`}>
      <p>
        <strong>{word}</strong> {result.feedback ?? result.explanation}
      </p>
      {result.modelAnswer && (
        <p>
          <strong>One good answer:</strong> {result.modelAnswer}
        </p>
      )}
    </div>
  );
}

function Summary({
  list,
  saved,
  context,
  heading,
}: {
  list: QuizQuestion[];
  saved: Record<number, Saved>;
  context: Context;
  heading: React.RefObject<HTMLElement | null>;
}) {
  const missed = list.filter((q) => (saved[q.id]?.result.score ?? 0) < PASS).length;
  const good = list.length - missed;
  const text = {
    quiz: missed
      ? `${missed === 1 ? "One question comes" : `${missed} questions come`} back in two days.`
      : "Nothing to repeat from this one.",
    review: missed
      ? "The ones you missed come back in two days. The rest come back later or are done."
      : "Each one comes back after a longer break, until you no longer need it.",
    placement: "Your map now shows where to start. Topics that were not in the quiz stay unseen.",
  }[context];
  return (
    <section className="quiz">
      <h2 ref={heading as never} tabIndex={-1}>
        {good} of {list.length} right
      </h2>
      <p className="soft">{text}</p>
      <div className="actions">
        {context === "placement" ? (
          <Link className="button" href="/map">
            See your map
          </Link>
        ) : (
          <Link className="button" href="/">
            Back to today
          </Link>
        )}
        {context === "quiz" && <Link href="/map">See your map</Link>}
      </div>
    </section>
  );
}

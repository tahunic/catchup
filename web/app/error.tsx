"use client";

export default function ErrorPage({ reset }: { reset: () => void }) {
  return (
    <main className="sign">
      <h1>This page did not load</h1>
      <p className="lead">The server or the database did not respond.</p>
      <div className="actions">
        <button className="button" onClick={reset}>
          Try again
        </button>
      </div>
    </main>
  );
}

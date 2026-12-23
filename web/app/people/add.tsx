"use client";

import { useActionState } from "react";
import { addPerson } from "@/app/actions";

export function AddPerson() {
  const [error, action, pending] = useActionState(addPerson, null);
  return (
    <form action={action}>
      <label htmlFor="email">Email on their GitHub account</label>
      <div className="add">
        <input id="email" name="email" type="email" required placeholder="friend@example.com" />
        <button className="button" disabled={pending}>
          Add
        </button>
      </div>
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
      <p className="soft small" style={{ marginTop: "0.5rem" }}>
        The app does not send an email. Share the link with them yourself.
      </p>
    </form>
  );
}

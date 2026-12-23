import type { Metadata } from "next";
import { removePerson } from "@/app/actions";
import { Shell } from "@/components/shell";
import { requireOwner } from "@/lib/auth";
import { db } from "@/lib/db";
import { AddPerson } from "./add";

export const metadata: Metadata = { title: "People" };

export default async function People() {
  const user = await requireOwner();
  const people = await db()<{ email: string; joined: boolean }[]>`
    select i.email, u.id is not null as joined from invites i
    left join users u on u.email = i.email order by i.added_at`;
  return (
    <Shell user={user}>
      <section>
        <h1>People</h1>
        <p className="lead">
          Only you and the people listed here can sign in. They read the same issues and get their
          own map, reviews and stats.
        </p>
      </section>
      <AddPerson />
      <section>
        <h2>Invited</h2>
        {people.length ? (
          <ul className="rows">
            {people.map((person) => (
              <li key={person.email} className="person">
                <span>
                  {person.email}{" "}
                  <span className="soft">{person.joined ? "has signed in" : "has not signed in yet"}</span>
                </span>
                <form action={removePerson}>
                  <input type="hidden" name="email" value={person.email} />
                  <button className="link" aria-label={`Remove ${person.email}`}>
                    Remove
                  </button>
                </form>
              </li>
            ))}
          </ul>
        ) : (
          <p className="soft">Nobody yet.</p>
        )}
        <p className="soft small" style={{ marginTop: "1rem" }}>
          Removing someone signs them out. Their progress is kept in case you add them again.
        </p>
      </section>
    </Shell>
  );
}

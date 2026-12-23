import "server-only";
import postgres from "postgres";

const store = globalThis as unknown as { sql?: postgres.Sql };

function connect() {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL is not set");
  return postgres(url, {
    max: 5,
    prepare: false, // works with Neon's pooled connections
    types: {
      // Counts and ids stay far below the safe integer limit.
      bigint: { to: 20, from: [20], parse: Number, serialize: String },
    } as never,
  });
}

/** Connects on first use, so the app can be built without a database. */
export function db(): postgres.Sql {
  return (store.sql ??= connect());
}

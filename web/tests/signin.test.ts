import { afterEach, beforeAll, expect, test, vi } from "vitest";

process.env.DATABASE_URL =
  process.env.TEST_DATABASE_URL ?? "postgres://catchup:catchup@localhost:5432/catchup_test";
process.env.OWNER_EMAIL = "owner@example.com";

const { authOptions } = await import("@/lib/auth");
const { db } = await import("@/lib/db");

beforeAll(async () => {
  await db()`insert into invites values ('friend@example.com') on conflict do nothing`;
  return async () => {
    await db()`delete from invites`;
    await db().end();
  };
});
afterEach(() => vi.unstubAllGlobals());

const account = { provider: "github", access_token: "t" };
async function signInWith(emails: object[], status = 200) {
  vi.stubGlobal("fetch", async () => new Response(JSON.stringify(emails), { status }));
  const input = { user: { email: "shown@example.com" }, account, token: {} } as never;
  const allowed = await authOptions.callbacks!.signIn!(input);
  const token = await authOptions.callbacks!.jwt!(input);
  return { allowed, email: token.email };
}

test("an invited address works even when it is not the primary one", async () => {
  const result = await signInWith([
    { email: "main@example.com", verified: true },
    { email: "Friend@example.com", verified: true },
  ]);
  expect(result).toEqual({ allowed: true, email: "friend@example.com" });
});

test("an unverified address is refused", async () => {
  const result = await signInWith([{ email: "owner@example.com", verified: false }]);
  expect(result).toEqual({ allowed: false, email: null });
});

test("strangers and GitHub errors are refused", async () => {
  expect((await signInWith([{ email: "x@example.com", verified: true }])).allowed).toBe(false);
  expect((await signInWith([], 500)).allowed).toBe(false);
});

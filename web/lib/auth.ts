import "server-only";
import { cache } from "react";
import { notFound, redirect } from "next/navigation";
import type { Account, NextAuthOptions } from "next-auth";
import { getServerSession } from "next-auth";
import Credentials from "next-auth/providers/credentials";
import GitHub from "next-auth/providers/github";
import { db } from "./db";

export type User = {
  id: string;
  email: string;
  name: string | null;
  image: string | null;
  placementDone: boolean;
  isOwner: boolean;
};

export const devLogin =
  process.env.NODE_ENV !== "production" && process.env.AUTH_DEV_LOGIN === "1";

export const normalize = (email: string) => email.trim().toLowerCase();

const isOwner = (email: string) =>
  !!process.env.OWNER_EMAIL && email === normalize(process.env.OWNER_EMAIL);

export async function isAllowed(email: string): Promise<boolean> {
  if (isOwner(email)) return true;
  const [invite] = await db()`select 1 from invites where email = ${email}`;
  return !!invite;
}

/**
 * Finds the invited address among the verified emails of a GitHub account. The profile alone is
 * not enough: its email can be hidden, and an unverified one could belong to somebody else.
 */
async function invitedEmail(account: Account | null, email?: string | null) {
  if (account?.provider === "dev") {
    return devLogin && email && (await isAllowed(normalize(email))) ? normalize(email) : null;
  }
  if (account?.provider !== "github" || !account.access_token) return null;
  const reply = await fetch("https://api.github.com/user/emails", {
    headers: {
      Authorization: `Bearer ${account.access_token}`,
      Accept: "application/vnd.github+json",
      "User-Agent": "catchup",
    },
    cache: "no-store",
  });
  if (!reply.ok) return null;
  const emails = (await reply.json()) as { email: string; verified: boolean }[];
  for (const entry of emails) {
    if (entry.verified && (await isAllowed(normalize(entry.email)))) return normalize(entry.email);
  }
  return null;
}

export const authOptions: NextAuthOptions = {
  session: { strategy: "jwt" },
  pages: { signIn: "/signin", error: "/signin" },
  providers: [
    GitHub({
      clientId: process.env.GITHUB_CLIENT_ID ?? "",
      clientSecret: process.env.GITHUB_CLIENT_SECRET ?? "",
    }),
    ...(devLogin
      ? [
          Credentials({
            id: "dev",
            credentials: { email: {} },
            authorize: (input) => {
              const email = normalize(input?.email ?? "");
              return email ? { id: email, email } : null;
            },
          }),
        ]
      : []),
  ],
  callbacks: {
    signIn: async ({ user, account }) => !!(await invitedEmail(account, user.email)),
    jwt: async ({ token, user, account }) => {
      if (account) token.email = await invitedEmail(account, user.email);
      return token;
    },
  },
};

/**
 * The signed-in user, or a redirect to the sign-in page. The invite list is checked on every
 * request, so removing someone takes effect at once.
 */
export const requireUser = cache(async (): Promise<User> => {
  const session = await getServerSession(authOptions);
  const email = session?.user?.email;
  if (!email || !(await isAllowed(email))) redirect("/signin");
  const [row] = await db()`
    insert into users (email, name, image)
    values (${email}, ${session.user?.name ?? null}, ${session.user?.image ?? null})
    on conflict (email) do update
      set name = coalesce(excluded.name, users.name), image = coalesce(excluded.image, users.image)
    returning id, email, name, image, placement_done_at`;
  return {
    id: row!.id,
    email,
    name: row!.name,
    image: row!.image,
    placementDone: !!row!.placement_done_at,
    isOwner: isOwner(email),
  };
});

export async function requireOwner(): Promise<User> {
  const user = await requireUser();
  if (!user.isOwner) notFound();
  return user;
}

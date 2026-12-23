"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { signIn, signOut } from "next-auth/react";
import { useState } from "react";

export function NavLink({ href, children }: { href: string; children: React.ReactNode }) {
  const current = usePathname() === href;
  return (
    <Link href={href} aria-current={current ? "page" : undefined}>
      {children}
    </Link>
  );
}

export function SignOut() {
  return (
    <button className="link" style={{ padding: 0 }} onClick={() => signOut({ callbackUrl: "/signin" })}>
      Sign out
    </button>
  );
}

export function SignInForms({ dev }: { dev: boolean }) {
  const [email, setEmail] = useState("");
  return (
    <>
      <form
        onSubmit={(event) => {
          event.preventDefault();
          signIn("github", { callbackUrl: "/" });
        }}
      >
        <button className="button">Sign in with GitHub</button>
      </form>
      {dev && (
        <form
          onSubmit={(event) => {
            event.preventDefault();
            signIn("dev", { email, callbackUrl: "/" });
          }}
        >
          <label htmlFor="email">Email (local development only)</label>
          <input
            id="email"
            type="email"
            required
            value={email}
            onChange={(event) => setEmail(event.target.value)}
          />
          <button className="button plain">Sign in with email</button>
        </form>
      )}
    </>
  );
}

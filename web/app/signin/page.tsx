import type { Metadata } from "next";
import { SignInForms } from "@/components/nav";
import { devLogin } from "@/lib/auth";

export const metadata: Metadata = { title: "Sign in" };

export default async function SignIn({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  const { error } = await searchParams;
  return (
    <main className="sign">
      <h1>Catchup</h1>
      <p className="lead">
        Three short reads a week on AI, and a map of what you still need to learn.
      </p>
      {error && (
        <p className="error" role="alert">
          {error === "AccessDenied"
            ? "None of the verified emails on that account is on the invite list. Ask the owner to add yours."
            : "Sign-in did not finish. Try again."}
        </p>
      )}
      <SignInForms dev={devLogin} />
    </main>
  );
}

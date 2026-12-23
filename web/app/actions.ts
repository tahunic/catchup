"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { AnswerError, type Answered, recordAnswer, type Submission } from "@/lib/answers";
import { normalize, requireOwner, requireUser } from "@/lib/auth";
import { db } from "@/lib/db";

const CONTEXTS = ["quiz", "review", "placement"];

export async function submitAnswer(input: Submission): Promise<Answered | { error: string }> {
  const user = await requireUser();
  if (
    !Number.isSafeInteger(input?.questionId) ||
    !CONTEXTS.includes(input.context) ||
    typeof input.answer !== "string"
  ) {
    return { error: "That answer could not be read. Reload the page and try again." };
  }
  try {
    return await recordAnswer(user.id, input);
  } catch (error) {
    if (error instanceof AnswerError) return { error: error.message };
    throw error;
  }
}

export async function markRead(issueId: number): Promise<void> {
  const user = await requireUser();
  if (!Number.isSafeInteger(issueId)) return;
  await db()`
    insert into reads (user_id, issue_id)
    select ${user.id}, id from issues where id = ${issueId} and status = 'published'
    on conflict do nothing`;
}

export async function skipPlacement(): Promise<void> {
  const user = await requireUser();
  await db()`update users set placement_done_at = coalesce(placement_done_at, now())
             where id = ${user.id}`;
  revalidatePath("/");
  redirect("/");
}

export async function addPerson(_: string | null, form: FormData): Promise<string | null> {
  await requireOwner();
  const email = normalize(String(form.get("email") ?? ""));
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return "Enter a full email address.";
  await db()`insert into invites (email) values (${email}) on conflict do nothing`;
  revalidatePath("/people");
  return null;
}

export async function removePerson(form: FormData): Promise<void> {
  await requireOwner();
  await db()`delete from invites where email = ${normalize(String(form.get("email") ?? ""))}`;
  revalidatePath("/people");
}

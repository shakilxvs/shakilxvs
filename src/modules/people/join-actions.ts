"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { z } from "zod";
import { getAuth } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { clientIp, limit } from "@/modules/forms/guard";
import { acceptInvite, InviteError } from "./invites";

export type JoinState = { error?: string; field?: "name" | "password" | "confirm" };

const schema = z
  .object({
    name: z.string().trim().min(1, { error: "Add your name." }).max(120),
    password: z.string().min(12, { error: "Use 12 characters or more." }).max(128, { error: "Use 128 characters or fewer." }),
    confirm: z.string(),
  })
  .refine((v) => v.password === v.confirm, { error: "The two passwords don't match.", path: ["confirm"] });

/**
 * Accepts a team invite: makes the account, signs the new member in and opens their profile
 * editor. The link works once (see claimInvite) and is rate limited per IP.
 */
export async function acceptTeamInvite(token: string, _prev: JoinState, fd: FormData): Promise<JoinState> {
  const ip = await clientIp();
  if (!(await limit(`form:join:${ip}`, 10, 10 * 60 * 1000)).ok) return { error: "Too many tries. Wait a few minutes and try again." };
  const parsed = schema.safeParse({ name: fd.get("name"), password: fd.get("password"), confirm: fd.get("confirm") });
  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    return { error: issue.message, field: issue.path[0] as JoinState["field"] };
  }

  let email: string;
  try {
    ({ email } = await acceptInvite({ auth: getAuth(), db: getDb(), token, name: parsed.data.name, password: parsed.data.password }));
  } catch (err) {
    if (err instanceof InviteError) return { error: err.message, ...(err.code === "password" ? { field: "password" as const } : {}) };
    throw err;
  }

  try {
    await getAuth().api.signInEmail({ body: { email, password: parsed.data.password }, headers: await headers() });
  } catch {
    redirect(`/sign-in?next=${encodeURIComponent("/hub/profile")}`);
  }
  redirect("/hub/profile?welcome=1");
}

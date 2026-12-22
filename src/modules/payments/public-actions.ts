"use server";

import { cookies } from "next/headers";
import { env } from "@/env";
import { getDb } from "@/lib/db";
import { guardSubmission } from "@/modules/forms/guard";
import { getStrings } from "@/modules/site/site-queries";
import { ACCESS_TTL_SEC, accessCookieName, accessToken, sameEmail } from "./access";
import { getPublicInvoice } from "./queries";
import { isInvoiceRef } from "./ref";

export type UnlockState = { status: "idle" | "error"; message?: string };

/**
 * The pay page's optional email check. A match sets an HttpOnly cookie bound to this ref for
 * two hours; the page and the proof endpoint both check it. Wrong emails get the same
 * answer as unknown invoices, and the shared form rate limit applies. Messages from Admin → Texts.
 */
export async function unlockInvoice(_prev: UnlockState, fd: FormData): Promise<UnlockState> {
  const s = await getStrings();
  const ref = String(fd.get("ref") ?? "");
  const email = String(fd.get("email") ?? "").trim().slice(0, 200);
  if (!isInvoiceRef(ref)) return { status: "error", message: s["pay.err.bad_link"] };
  const guard = await guardSubmission("pay-unlock", fd);
  if (!guard.ok) return { status: "error", message: guard.message };
  if (guard.bot) return { status: "error", message: s["pay.err.email_mismatch"] };
  if (!email) return { status: "error", message: s["pay.err.email_missing"] };
  const inv = await getPublicInvoice(getDb(), ref);
  if (!inv || !sameEmail(email, inv.clientEmail)) return { status: "error", message: s["pay.err.email_mismatch"] };
  const jar = await cookies();
  jar.set(accessCookieName(ref), accessToken(env().authSecret, ref), {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: ACCESS_TTL_SEC,
  });
  return { status: "idle" };
}

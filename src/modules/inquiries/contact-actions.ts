"use server";

import { after } from "next/server";
import { getDb } from "@/lib/db";
import { contentFromDb } from "@/modules/content/source";
import { guardSubmission } from "@/modules/forms/guard";
import { recordSubmission } from "@/modules/forms/record";
import type { FormState } from "@/modules/forms/types";
import { zodFieldErrors } from "@/modules/forms/zod";
import { getStrings } from "@/modules/site/site-queries";
import { contactFromFormData, parseContact } from "./contact-schema";
import { notifyContact } from "./notify";
import { storeContact } from "./store";

/**
 * Contact page, short routes (general, partnership, consultation, client support, existing project
 * support). Same path as the project brief: bot checks (honeypot, rate limit, Turnstile/BotID),
 * Zod, save to the inbox with the route's inquiry type, then a confirmation to the sender and an
 * alert to the admins after the response. A failed save is logged and the sender still gets the
 * confirmation screen.
 */
export async function submitContact(_prev: FormState, formData: FormData): Promise<FormState> {
  const guard = await guardSubmission("contact", formData);
  if (!guard.ok) return { status: "error", message: guard.message };
  if (guard.bot) return { status: "success", ref: "OK" };

  const { route, values } = contactFromFormData(formData);
  const s = await getStrings();
  const parsed = parseContact(route, values, s);
  if (!parsed.ok) {
    if (parsed.unknownRoute) return { status: "error", message: s["form.common.err.generic"] };
    return { status: "error", message: s["form.common.err.fields"], fieldErrors: zodFieldErrors(parsed.error) };
  }
  const data = parsed.data;
  const { ref } = await recordSubmission("contact", { route: data.route.slug, ...data.extras, name: data.name });
  let inquiryId: string | null = null;
  if (contentFromDb()) {
    try {
      inquiryId = await storeContact(getDb(), data, ref);
    } catch (err) {
      // No error message: driver errors echo the query params, which hold the sender's details.
      const e = err as { code?: string; cause?: { code?: string } };
      console.error(
        JSON.stringify({ event: "inquiry.store_failed", ref, type: data.route.type, code: e?.cause?.code ?? e?.code ?? null, at: new Date().toISOString() }),
      );
    }
  }
  after(() => notifyContact(data, ref, inquiryId));
  return { status: "success", ref };
}

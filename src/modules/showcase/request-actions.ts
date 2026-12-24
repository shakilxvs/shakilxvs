"use server";

import { randomBytes } from "node:crypto";
import { getDb } from "@/lib/db";
import { upsertContact } from "@/modules/contacts/store";
import { testimonials } from "@/lib/db/schema";
import { contentFromDb } from "@/modules/content/source";
import { guardSubmission } from "@/modules/forms/guard";
import type { FormState } from "@/modules/forms/types";
import { zodFieldErrors } from "@/modules/forms/zod";
import { getStrings } from "@/modules/site/site-queries";
import { requestLinkMatches } from "./request-link";
import { makeRequestSchema } from "./testimonial-fields";

/**
 * A client's testimonial, sent through the owner's private request link (/testimonial/<token>).
 * Same bot checks as the contact form. It lands hidden and pending: nothing is public until the
 * owner approves it in the site editor (Testimonials) or /admin/testimonials.
 */
export async function submitTestimonial(_prev: FormState, formData: FormData): Promise<FormState> {
  const token = String(formData.get("token") ?? "");
  const s = await getStrings();
  if (!contentFromDb() || !(await requestLinkMatches(token))) {
    return { status: "error", message: s["testimonial_request.err.link"] };
  }
  const guard = await guardSubmission("testimonial", formData);
  if (!guard.ok) return { status: "error", message: guard.message };
  if (guard.bot) return { status: "success", ref: "OK" };

  const parsed = makeRequestSchema(s).safeParse({
    name: formData.get("name") ?? "",
    email: String(formData.get("email") ?? "").trim(),
    role: formData.get("role") ?? "",
    company: formData.get("company") ?? "",
    quote: formData.get("quote") ?? "",
    rating: formData.get("rating") ?? "",
    consent: formData.get("consent") ?? "",
  });
  if (!parsed.success) return { status: "error", message: s["testimonial_request.err.fields"], fieldErrors: zodFieldErrors(parsed.error) };
  const v = parsed.data;
  try {
    await getDb()
      .insert(testimonials)
      .values({
        quote: v.quote,
        name: v.name,
        role: v.role,
        company: v.company,
        rating: v.rating ? Number(v.rating) : null,
        contactEmail: v.email,
        source: `request:${randomBytes(9).toString("base64url")}`,
        status: "draft",
        pending: true,
        givenAt: new Date(),
        // Last in the list until the owner moves it.
        sortOrder: 100000,
      });
  } catch (err) {
    // No error message: driver errors echo the query params, which hold the sender's details.
    const e = err as { code?: string; cause?: { code?: string } };
    console.error(JSON.stringify({ event: "testimonial.request_store_failed", code: e?.cause?.code ?? e?.code ?? null, at: new Date().toISOString() }));
    return { status: "error", message: s["testimonial_request.err.save"] };
  }
  // Someone leaving a testimonial worked with the studio: a client.
  await upsertContact(getDb(), { email: v.email, name: v.name, type: "client", source: "review" });
  return { status: "success", ref: "OK" };
}

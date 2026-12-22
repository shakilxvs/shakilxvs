"use server";

import { randomBytes } from "node:crypto";
import { getDb } from "@/lib/db";
import { testimonials } from "@/lib/db/schema";
import { contentFromDb } from "@/modules/content/source";
import { guardSubmission } from "@/modules/forms/guard";
import type { FormState } from "@/modules/forms/types";
import { zodFieldErrors } from "@/modules/forms/zod";
import { requestLinkMatches } from "./request-link";
import { requestSchema } from "./testimonial-fields";

/**
 * A client's testimonial, sent through the owner's private request link (/testimonial/<token>).
 * Same bot checks as the contact form. It lands hidden and pending: nothing is public until the
 * owner approves it in the site editor (Testimonials) or /admin/testimonials.
 */
export async function submitTestimonial(_prev: FormState, formData: FormData): Promise<FormState> {
  const token = String(formData.get("token") ?? "");
  if (!contentFromDb() || !(await requestLinkMatches(token))) {
    return { status: "error", message: "This link is no longer active. Ask for a new one." };
  }
  const guard = await guardSubmission("testimonial", formData);
  if (!guard.ok) return { status: "error", message: guard.message };
  if (guard.bot) return { status: "success", ref: "OK" };

  const parsed = requestSchema.safeParse({
    name: formData.get("name") ?? "",
    email: String(formData.get("email") ?? "").trim(),
    role: formData.get("role") ?? "",
    company: formData.get("company") ?? "",
    quote: formData.get("quote") ?? "",
    rating: formData.get("rating") ?? "",
    consent: formData.get("consent") ?? "",
  });
  if (!parsed.success) return { status: "error", message: "Some fields need a look.", fieldErrors: zodFieldErrors(parsed.error) };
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
    return { status: "error", message: "We could not save it just now. Please try again in a minute." };
  }
  return { status: "success", ref: "OK" };
}

import { after } from "next/server";
import { getDb } from "@/lib/db";
import { leadFromFormData, leadSchema, leadToBrief } from "@/modules/assistant/lead";
import { storeLead } from "@/modules/assistant/lead-store";
import { getAssistantConfig } from "@/modules/assistant/server";
import { recordUsage, setLeadRef } from "@/modules/assistant/store";
import { contentFromDb } from "@/modules/content/source";
import { guardSubmission } from "@/modules/forms/guard";
import { recordSubmission } from "@/modules/forms/record";
import { zodFieldErrors } from "@/modules/forms/zod";
import { notifyInquiry } from "@/modules/inquiries/notify";

export const dynamic = "force-dynamic";

/**
 * POST /api/assistant/lead (FormData): the quote form inside the widget. Same checks as every
 * public form (honeypot, per-IP limit, Turnstile), then an inbox inquiry with source
 * "assistant" and the usual confirmation + admin alert emails.
 */
export async function POST(req: Request) {
  let fd: FormData;
  try {
    fd = await req.formData();
  } catch {
    return Response.json({ status: "error", message: "Bad request." }, { status: 400 });
  }
  const guard = await guardSubmission("assistant", fd);
  if (!guard.ok) return Response.json({ status: "error", message: guard.message }, { status: 429 });
  if (guard.bot) return Response.json({ status: "success", ref: "OK" });

  const parsed = leadSchema.safeParse(leadFromFormData(fd));
  // Field errors are an expected answer the form shows inline, not a failed request: a 4xx
  // here would print a console error in the visitor's browser on every incomplete submit.
  if (!parsed.success) return Response.json({ status: "error", message: "Some answers need a look.", fieldErrors: zodFieldErrors(parsed.error) });
  const lead = parsed.data;

  const { ref } = await recordSubmission("assistant", { name: lead.name, email: lead.email, brief: lead.brief });
  let inquiryId: string | null = null;
  if (contentFromDb()) {
    const db = getDb();
    try {
      inquiryId = await storeLead(db, lead, ref);
      await recordUsage(db, { kind: "lead" });
      const settings = await getAssistantConfig();
      if (lead.sessionId && settings.logConversations) await setLeadRef(db, lead.sessionId, ref);
    } catch (err) {
      const e = err as { code?: string; cause?: { code?: string } };
      console.error(JSON.stringify({ event: "assistant.lead_store_failed", ref, code: e?.cause?.code ?? e?.code ?? null }));
    }
  }
  const brief = leadToBrief(lead);
  after(() => notifyInquiry(brief, ref, inquiryId));
  return Response.json({ status: "success", ref }, { headers: { "Cache-Control": "no-store" } });
}

import type { Metadata } from "next";
import Link from "next/link";
import { env } from "@/env";
import { fmtDate } from "@/components/admin/ui";
import { requireAdmin } from "@/modules/admin/context";
import { replyToAddress } from "@/modules/email";
import { contactDirectory, getComposition, listCompositions, listSignatures } from "@/modules/email/composer";
import { firstLine, normalize, type Block } from "@/modules/email/rich";
import { testRecipient } from "@/modules/email/tokens";
import { Composer, type ComposerDraft } from "../_composer/composer";
import { CancelScheduledForm, DeleteDraftForm } from "../_composer/row-forms";

export const metadata: Metadata = { title: "Compose" };

const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";
const UUID = /^[0-9a-f-]{36}$/i;
const blocks = (v: unknown) => normalize(Array.isArray(v) ? (v as Block[]) : []);

/** Scheduled emails whose time hasn't come yet. */
function upcoming<T extends { state: string; scheduledFor: Date | null }>(rows: T[]): T[] {
  const now = Date.now();
  return rows.filter((c) => c.state === "scheduled" && c.scheduledFor && c.scheduledFor.getTime() > now);
}

export default async function Page({ searchParams }: PageProps<"/admin/email/compose">) {
  const ctx = await requireAdmin("/admin/email/compose");
  const sp = await searchParams;
  const draftId = one(sp.draft);
  const templateId = one(sp.template);

  const [contacts, signatures, templates, compositions, draftRow, templateRow] = await Promise.all([
    contactDirectory(ctx.db),
    listSignatures(ctx.db),
    listCompositions(ctx.db, "template"),
    listCompositions(ctx.db, "draft"),
    UUID.test(draftId) ? getComposition(ctx.db, draftId, "draft") : null,
    UUID.test(templateId) ? getComposition(ctx.db, templateId, "template") : null,
  ]);

  const open = compositions.filter((c) => c.state === "open");
  const scheduled = upcoming(compositions);
  const defaultSignature = signatures.find((s) => s.isDefault)?.id ?? "";

  let draft: ComposerDraft | null = null;
  if (draftRow && draftRow.state === "open") {
    draft = {
      id: draftRow.id,
      to: draftRow.toList,
      cc: draftRow.ccList,
      bcc: draftRow.bccList,
      subject: draftRow.subject,
      preheader: draftRow.preheader,
      body: blocks(draftRow.body),
      signatureId: draftRow.signatureId,
      attachments: draftRow.attachments,
    };
  } else if (templateRow) {
    draft = {
      id: "",
      to: [],
      cc: [],
      bcc: [],
      subject: templateRow.subject,
      preheader: templateRow.preheader,
      body: blocks(templateRow.body),
      signatureId: templateRow.signatureId ?? defaultSignature ?? null,
      attachments: [],
    };
  }
  const addresses = (v: string, max: number) =>
    v
      .split(",")
      .map((s) => s.trim())
      .filter((s) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s))
      .slice(0, max);
  // ?bcc= (Contacts → Email selected): the people stay hidden from each other, and the
  // studio's own address goes in To so the email can be sent as it is.
  const prefillBcc = addresses(one(sp.bcc), 49);
  const prefillTo = addresses(one(sp.to), 10);
  if (prefillBcc.length && !prefillTo.length) prefillTo.push(replyToAddress());

  const sent = one(sp.sent);
  const scheduledAt = one(sp.scheduled);
  const skipped = Number(one(sp.skipped)) || 0;
  const banner = sent
    ? `Sent to ${sent} ${sent === "1" ? "person" : "people"}.${one(sp.queued) ? " Today's limit was reached, so it waits in the queue for the next run." : ""}`
    : scheduledAt
      ? `Scheduled for ${fmtDate(scheduledAt, true)}. You can cancel it below until then.`
      : one(sp.deleted)
        ? "Draft deleted."
        : one(sp.cancelled)
          ? "Cancelled. It won't be sent."
          : draftId && !draft
            ? "That draft was sent, scheduled or deleted."
            : "";

  return (
    <>
      {banner ? (
        <p className="a-banner" data-tone={draftId && !draft ? "error" : "ok"} role="status" style={{ margin: "0 0 20px" }}>
          {banner}
          {skipped ? ` ${skipped} suppressed address${skipped === 1 ? " was" : "es were"} left out.` : ""}
        </p>
      ) : null}

      <div className="ec-top">
        <h2 className="ec-title">{draft?.id ? "Edit draft" : "New email"}</h2>
        {draft?.id ? (
          <div className="ec-top-act">
            <DeleteDraftForm id={draft.id} />
            <Link className="btn bs a-btn a-btn-sm" href="/admin/email/compose">
              New email
            </Link>
          </div>
        ) : null}
      </div>

      <Composer
        key={`${draftId}|${templateId}|${sent}|${scheduledAt}`}
        contacts={contacts}
        signatures={signatures.map((s) => ({ id: s.id, label: s.label, isDefault: s.isDefault }))}
        templates={templates.map((t) => ({
          id: t.id,
          name: t.name,
          subject: t.subject,
          preheader: t.preheader,
          body: blocks(t.body),
          signatureId: t.signatureId,
        }))}
        draft={draft}
        defaultSignatureId={defaultSignature}
        testTo={testRecipient(ctx.email, env().ADMIN_EMAILS)}
        replyTo={replyToAddress()}
        prefillTo={prefillTo}
        prefillBcc={prefillBcc}
      />

      <div className="ec-lists">
        <section className="a-card" aria-labelledby="drafts-h">
          <div className="a-card-h">
            <h2 id="drafts-h">Drafts</h2>
          </div>
          {open.length ? (
            <ul className="ec-items">
              {open.map((d) => (
                <li key={d.id} aria-current={d.id === draft?.id ? "true" : undefined}>
                  <Link href={`/admin/email/compose?draft=${d.id}`}>
                    <strong>{d.subject || "No subject"}</strong>
                    <span>
                      {d.toList.length ? d.toList.slice(0, 2).join(", ") + (d.toList.length > 2 ? ` +${d.toList.length - 2}` : "") : "No recipients yet"} ·
                      saved {fmtDate(d.updatedAt, true)}
                    </span>
                    <span className="ec-items-x">{firstLine(blocks(d.body), 90)}</span>
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <p className="e-note">Saved drafts show here. Use Save draft to keep one for later.</p>
          )}
        </section>
        <section className="a-card" aria-labelledby="sched-h">
          <div className="a-card-h">
            <h2 id="sched-h">Scheduled</h2>
          </div>
          {scheduled.length ? (
            <ul className="ec-items">
              {scheduled.map((d) => (
                <li key={d.id}>
                  <div className="ec-items-row">
                    <div>
                      <strong>{d.subject}</strong>
                      <span>
                        {fmtDate(d.scheduledFor, true)} · {d.toList.length + d.ccList.length + d.bccList.length} recipient
                        {d.toList.length + d.ccList.length + d.bccList.length === 1 ? "" : "s"}
                      </span>
                    </div>
                    <CancelScheduledForm id={d.id} />
                  </div>
                </li>
              ))}
            </ul>
          ) : (
            <p className="e-note">Nothing scheduled. Use Schedule… to send at a set time, up to 30 days ahead.</p>
          )}
        </section>
      </div>
    </>
  );
}

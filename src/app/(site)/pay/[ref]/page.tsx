import type { Metadata } from "next";
import { cookies } from "next/headers";
import { notFound } from "next/navigation";
import { pastel } from "@/components/ui/pastel";
import { env } from "@/env";
import { getDb } from "@/lib/db";
import { SITE } from "@/lib/site";
import { accessCookieName, hasAccess } from "@/modules/payments/access";
import { fmtDay } from "@/modules/payments/format";
import { fillMethodText, hasPlaceholders, methodsFor } from "@/modules/payments/methods";
import { amountDue, formatMinor, formatMoney, formatPercent, formatQuantity } from "@/modules/payments/money";
import { getPaymentMethods, getPublicInvoice } from "@/modules/payments/queries";
import { isInvoiceRef } from "@/modules/payments/ref";
import { MAX_PENDING_PROOFS, dhakaToday } from "@/modules/payments/status";
import { MethodTabs, PrintButton, ProofForm, UnlockForm, type ShownMethod } from "./pay-client";
import s from "../pay.module.css";

export const dynamic = "force-dynamic";

/** Pay links are private: never indexed, never cached, no referrer to third parties. */
export const metadata: Metadata = {
  title: "Pay an invoice",
  robots: { index: false, follow: false, nocache: true },
  referrer: "no-referrer",
};

const SAFE = [
  { t: "Match the reference", s: "Every payment for this invoice uses the invoice number as its reference." },
  { t: "No PINs, ever", s: "We never ask for a PIN, OTP or password." },
  { t: "Details don't change by email", s: "If you get new payment details, check with us on a known address first." },
  { t: "Ask first", s: SITE.email },
];

function Hero({ number, children }: { number?: string; children?: React.ReactNode }) {
  return (
    <>
      <h1 className="h1" style={{ maxWidth: "14ch", fontSize: "clamp(44px, 7vw, 96px)" }}>
        <span className="lnw">
          <span className="ln">Pay invoice</span>
        </span>
        {number ? (
          <span className="lnw">
            <span className="ln">{number}.</span>
          </span>
        ) : null}
      </h1>
      {children}
    </>
  );
}

export default async function PayPage({ params }: { params: Promise<{ ref: string }> }) {
  const { ref } = await params;
  if (!isInvoiceRef(ref)) notFound();
  const db = getDb();
  const pub = await getPublicInvoice(db, ref);
  if (!pub) notFound();
  const inv = pub.invoice;

  if (inv.emailCheck) {
    const token = (await cookies()).get(accessCookieName(ref))?.value;
    if (!hasAccess(env().authSecret, ref, token)) {
      return (
        <section className="bgp hero" aria-labelledby="pay-h">
          <div className="w">
            <div id="pay-h">
              <Hero>
                <p className="lead" style={{ marginTop: 28 }}>
                  Type the email this invoice was sent to, so we know it&apos;s you.
                </p>
              </Hero>
            </div>
            <div className={s.card} style={{ maxWidth: 520, marginTop: 40 }}>
              <UnlockForm refCode={ref} />
            </div>
          </div>
        </section>
      );
    }
  }

  const due = amountDue(inv.totalMinor, inv.paidMinor);
  const money = (n: number) => formatMoney(n, inv.currency);
  const vars = { ref: inv.number, amount: money(due), currency: inv.currency };
  const configured = methodsFor(await getPaymentMethods(db), inv.currency);
  const sample = configured.some(hasPlaceholders);
  const methods: ShownMethod[] = configured.map((m) => ({
    key: m.key,
    label: m.label,
    steps: m.steps.map((t) => fillMethodText(t, vars)),
    fields: [...m.fields, { label: "Reference", value: inv.number }],
    note: fillMethodText(m.note, vars),
    warning: m.warning,
    txLabel: m.txLabel,
  }));
  const pending = pub.submissions.filter((x) => x.status === "pending");
  const latest = pub.submissions[0];
  const rejected = latest?.status === "rejected" ? latest : null;
  const open = ["sent", "overdue", "partially_paid", "proof_received"].includes(inv.status);
  const canSend = open && pending.length < MAX_PENDING_PROOFS && methods.length > 0;

  return (
    <section className="bgp hero" aria-labelledby="pay-h">
      <div className="w">
        <div id="pay-h">
          <Hero number={inv.number}>
            <p className="lead" style={{ marginTop: 28 }}>
              {inv.status === "paid"
                ? "Paid in full. Thank you."
                : inv.status === "void"
                  ? "This invoice was cancelled. Nothing is due."
                  : "Pick a method below. We confirm every payment by hand."}
            </p>
          </Hero>
        </div>
        {open ? (
          <ol className={`${s.steps} ${s.noprint}`} aria-label="How it works">
            <li>
              <span>1</span>Pick a method
            </li>
            <li>
              <span>2</span>Send {money(due)}
            </li>
            <li>
              <span>3</span>Upload proof
            </li>
            <li>
              <span>4</span>We confirm by email
            </li>
          </ol>
        ) : null}

        <div className={s.grid}>
          <div className={s.col}>
            <section className={s.card} aria-labelledby="inv-h">
              <h2 id="inv-h" className={s.cardTitle}>
                Invoice {inv.number}
                <span className={s.noprint}>
                  <PrintButton />
                </span>
              </h2>
              <dl className={s.meta}>
                <div>
                  <dt>Billed to</dt>
                  <dd>
                    {pub.clientName}
                    {pub.clientCompany ? `, ${pub.clientCompany}` : ""}
                  </dd>
                </div>
                <div>
                  <dt>Issued</dt>
                  <dd>{fmtDay(inv.issueDate)}</dd>
                </div>
                <div>
                  <dt>Due</dt>
                  <dd>{fmtDay(inv.dueDate)}</dd>
                </div>
              </dl>
              {inv.title ? <p style={{ margin: "0 0 12px", fontWeight: 600 }}>{inv.title}</p> : null}
              <table className={s.lines} aria-label="Invoice lines">
                <tbody>
                  {pub.items.map((it) => (
                    <tr key={it.id}>
                      <td style={{ whiteSpace: "pre-line" }}>
                        {it.description}
                        {it.quantity !== 100 ? <span className={s.hint}> × {formatQuantity(it.quantity)}</span> : null}
                      </td>
                      <td>{money(it.amountMinor)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <dl className={s.totals}>
                {inv.discountMinor || inv.taxMinor ? (
                  <>
                    <dt>Subtotal</dt>
                    <dd>{money(inv.subtotalMinor)}</dd>
                  </>
                ) : null}
                {inv.discountMinor ? (
                  <>
                    <dt>Discount</dt>
                    <dd>−{money(inv.discountMinor)}</dd>
                  </>
                ) : null}
                {inv.taxMinor ? (
                  <>
                    <dt>Tax ({formatPercent(inv.taxRateBp)}%)</dt>
                    <dd>{money(inv.taxMinor)}</dd>
                  </>
                ) : null}
                <dt>Total</dt>
                <dd>{money(inv.totalMinor)}</dd>
                {inv.paidMinor ? (
                  <>
                    <dt>Paid</dt>
                    <dd>−{money(inv.paidMinor)}</dd>
                  </>
                ) : null}
                {inv.status !== "void" ? (
                  <>
                    <dt className={s.grand}>Amount due</dt>
                    <dd className={s.grand}>{money(due)}</dd>
                  </>
                ) : null}
              </dl>
              {inv.notes ? <p style={{ margin: "20px 0 0", whiteSpace: "pre-wrap", color: "var(--ink2)" }}>{inv.notes}</p> : null}

              {inv.status === "paid" ? (
                <div className={s.status} data-tone="ok" role="status">
                  Paid. Thank you.
                  {pub.payments.map((p) => (
                    <p key={p.receiptNumber}>
                      {money(p.amountMinor)} by {p.methodLabel} on {fmtDay(p.receivedOn)} · receipt {p.receiptNumber}
                    </p>
                  ))}
                </div>
              ) : pending.length ? (
                <div className={s.status} data-tone="accent" role="status">
                  Proof received, awaiting confirmation
                  <p>Thanks. The invoice stays open until we confirm the money has arrived. We email you either way.</p>
                </div>
              ) : rejected ? (
                <div className={s.status} data-tone="danger" role="status">
                  We couldn&apos;t confirm your last proof
                  {rejected.rejectMessage ? <p style={{ whiteSpace: "pre-wrap" }}>{rejected.rejectMessage}</p> : null}
                </div>
              ) : inv.status === "overdue" ? (
                <div className={s.status} data-tone="danger" role="status">
                  Overdue since {fmtDay(inv.dueDate)}
                  <p>If you&apos;ve already paid, upload the proof below so we can match it.</p>
                </div>
              ) : inv.status === "partially_paid" ? (
                <div className={s.status} role="status">
                  Partly paid. {money(due)} is still due.
                </div>
              ) : null}
            </section>

            {open && methods.length ? (
              <section className={`${s.card} ${s.noprint}`} aria-labelledby="how-h">
                <h2 id="how-h" className={s.cardTitle}>
                  How to pay
                  {sample ? <span className={s.sample}>Sample details</span> : null}
                </h2>
                <p style={{ margin: "0 0 20px" }}>
                  Use <strong>{inv.number}</strong> as the reference, whichever you choose.
                </p>
                <MethodTabs methods={methods} />
              </section>
            ) : null}
            {open && !methods.length ? (
              <section className={`${s.card} ${s.noprint}`}>
                <p style={{ margin: 0 }}>
                  Payment details for {inv.currency} aren&apos;t listed yet. Email <a href={`mailto:${SITE.email}`}>{SITE.email}</a> and we&apos;ll send them.
                </p>
              </section>
            ) : null}

            {canSend ? (
              <section className={`${s.card} ${s.noprint}`} aria-labelledby="proof-h" id="proof">
                <h2 id="proof-h" className={s.cardTitle}>
                  {pending.length ? "Send another proof" : "Already paid? Upload proof"}
                </h2>
                <p style={{ margin: "0 0 20px", color: "var(--ink2)" }}>Send us your receipt so we can match it.</p>
                <ProofForm refCode={ref} methods={methods} amount={formatMinor(due, inv.currency)} currency={inv.currency} today={dhakaToday()} />
              </section>
            ) : null}
          </div>

          <aside className={`${s.col} ${s.noprint}`} aria-label="Paying safely">
            <section className={`pastel ${s.card} ${s.safe}`} style={pastel(3)}>
              <h2 className={s.cardTitle}>Paying safely</h2>
              <p style={{ margin: "0 0 18px" }}>If anything looks off, email us before you pay.</p>
              <ul>
                {SAFE.map((x) => (
                  <li key={x.t}>
                    <b>{x.t}</b>
                    <span>{x.s}</span>
                  </li>
                ))}
              </ul>
            </section>
            <p className={s.hint} style={{ margin: 0 }}>
              Questions? <a href={`mailto:${SITE.email}`}>{SITE.email}</a>
            </p>
          </aside>
        </div>
      </div>
    </section>
  );
}

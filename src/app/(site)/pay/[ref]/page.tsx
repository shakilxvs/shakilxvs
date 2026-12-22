import type { Metadata } from "next";
import { cookies } from "next/headers";
import { notFound } from "next/navigation";
import { pastel } from "@/components/ui/pastel";
import { env } from "@/env";
import { getDb } from "@/lib/db";
import { SITE } from "@/lib/site";
import { accessCookieName, hasAccess } from "@/modules/payments/access";
import { dhakaDay, fmtDay } from "@/lib/format";
import { fillMethodText, hasPlaceholders, methodsFor } from "@/modules/payments/methods";
import { amountDue, formatMinor, formatMoney, formatPercent, formatQuantity } from "@/modules/payments/money";
import { getPaymentMethods, getPublicInvoice } from "@/modules/payments/queries";
import { isInvoiceRef } from "@/modules/payments/ref";
import { MAX_PENDING_PROOFS } from "@/modules/payments/status";
import { getStrings } from "@/modules/site/site-queries";
import { fmt, pick, type Strings } from "@/modules/site/strings";
import { MethodTabs, PrintButton, ProofForm, UnlockForm, type ShownMethod } from "./pay-client";
import { PAY_CLIENT_KEYS } from "./pay-labels";
import s from "../pay.module.css";

export const dynamic = "force-dynamic";

/** Pay links are private: never indexed, never cached, no referrer to third parties. */
export async function generateMetadata(): Promise<Metadata> {
  const t = await getStrings();
  return {
    title: t["pay.meta_title"],
    robots: { index: false, follow: false, nocache: true },
    referrer: "no-referrer",
  };
}

/** Paying-safely tips (Admin → Texts); the last one points at the studio email. */
const safeTips = (t: Strings) => [
  { t: t["pay.safe.ref_title"], s: t["pay.safe.ref_text"] },
  { t: t["pay.safe.pin_title"], s: t["pay.safe.pin_text"] },
  { t: t["pay.safe.change_title"], s: t["pay.safe.change_text"] },
  { t: t["pay.safe.ask_title"], s: SITE.email },
];

/** Text with one `{name}` placeholder rendered as `node` (bold number, email link). */
function around(text: string, name: string, node: React.ReactNode, vars: Record<string, string> = {}) {
  const [before, ...rest] = text.split(`{${name}}`);
  if (!rest.length) return fmt(text, vars);
  return (
    <>
      {fmt(before, vars)}
      {node}
      {fmt(rest.join(`{${name}}`), vars)}
    </>
  );
}

function Hero({ title, number, children }: { title: string; number?: string; children?: React.ReactNode }) {
  return (
    <>
      <h1 className="h1" style={{ maxWidth: "14ch", fontSize: "clamp(44px, 7vw, 96px)" }}>
        <span className="lnw">
          <span className="ln">{title}</span>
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
  const [pub, t] = await Promise.all([getPublicInvoice(db, ref), getStrings()]);
  if (!pub) notFound();
  const labels = pick(t, [...PAY_CLIENT_KEYS]);
  const inv = pub.invoice;

  if (inv.emailCheck) {
    const token = (await cookies()).get(accessCookieName(ref))?.value;
    if (!hasAccess(env().authSecret, ref, token)) {
      return (
        <section className="bgp hero" aria-labelledby="pay-h">
          <div className="w">
            <div id="pay-h">
              <Hero title={t["pay.hero"]}>
                <p className="lead" style={{ marginTop: 28 }}>
                  {t["pay.unlock.lead"]}
                </p>
              </Hero>
            </div>
            <div className={s.card} style={{ maxWidth: 520, marginTop: 40 }}>
              <UnlockForm refCode={ref} labels={labels} />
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
    fields: [...m.fields, { label: t["pay.how.reference_field"], value: inv.number }],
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
          <Hero title={t["pay.hero"]} number={inv.number}>
            <p className="lead" style={{ marginTop: 28 }}>
              {inv.status === "paid" ? t["pay.lead.paid"] : inv.status === "void" ? t["pay.lead.void"] : t["pay.lead.open"]}
            </p>
          </Hero>
        </div>
        {open ? (
          <ol className={`${s.steps} ${s.noprint}`} aria-label={t["pay.steps.aria"]}>
            <li>
              <span>1</span>
              {t["pay.steps.pick"]}
            </li>
            <li>
              <span>2</span>
              {fmt(t["pay.steps.send"], { amount: money(due) })}
            </li>
            <li>
              <span>3</span>
              {t["pay.steps.upload"]}
            </li>
            <li>
              <span>4</span>
              {t["pay.steps.confirm"]}
            </li>
          </ol>
        ) : null}

        <div className={s.grid}>
          <div className={s.col}>
            <section className={s.card} aria-labelledby="inv-h">
              <h2 id="inv-h" className={s.cardTitle}>
                {fmt(t["pay.invoice.title"], { number: inv.number })}
                <span className={s.noprint}>
                  <PrintButton label={t["pay.print"]} />
                </span>
              </h2>
              <dl className={s.meta}>
                <div>
                  <dt>{t["pay.invoice.billed_to"]}</dt>
                  <dd>
                    {pub.clientName}
                    {pub.clientCompany ? `, ${pub.clientCompany}` : ""}
                  </dd>
                </div>
                <div>
                  <dt>{t["pay.invoice.issued"]}</dt>
                  <dd>{fmtDay(inv.issueDate)}</dd>
                </div>
                <div>
                  <dt>{t["pay.invoice.due"]}</dt>
                  <dd>{fmtDay(inv.dueDate)}</dd>
                </div>
              </dl>
              {inv.title ? <p style={{ margin: "0 0 12px", fontWeight: 600 }}>{inv.title}</p> : null}
              <table className={s.lines} aria-label={t["pay.invoice.lines_aria"]}>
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
                    <dt>{t["pay.invoice.subtotal"]}</dt>
                    <dd>{money(inv.subtotalMinor)}</dd>
                  </>
                ) : null}
                {inv.discountMinor ? (
                  <>
                    <dt>{t["pay.invoice.discount"]}</dt>
                    <dd>−{money(inv.discountMinor)}</dd>
                  </>
                ) : null}
                {inv.taxMinor ? (
                  <>
                    <dt>{fmt(t["pay.invoice.tax"], { rate: formatPercent(inv.taxRateBp) })}</dt>
                    <dd>{money(inv.taxMinor)}</dd>
                  </>
                ) : null}
                <dt>{t["pay.invoice.total"]}</dt>
                <dd>{money(inv.totalMinor)}</dd>
                {inv.paidMinor ? (
                  <>
                    <dt>{t["pay.invoice.paid"]}</dt>
                    <dd>−{money(inv.paidMinor)}</dd>
                  </>
                ) : null}
                {inv.status !== "void" ? (
                  <>
                    <dt className={s.grand}>{t["pay.invoice.amount_due"]}</dt>
                    <dd className={s.grand}>{money(due)}</dd>
                  </>
                ) : null}
              </dl>
              {inv.notes ? <p style={{ margin: "20px 0 0", whiteSpace: "pre-wrap", color: "var(--ink2)" }}>{inv.notes}</p> : null}

              {inv.status === "paid" ? (
                <div className={s.status} data-tone="ok" role="status">
                  {t["pay.status.paid"]}
                  {pub.payments.map((p) => (
                    <p key={p.receiptNumber}>
                      {fmt(t["pay.status.payment_line"], {
                        amount: money(p.amountMinor),
                        method: p.methodLabel,
                        date: fmtDay(p.receivedOn),
                        receipt: p.receiptNumber,
                      })}
                    </p>
                  ))}
                </div>
              ) : pending.length ? (
                <div className={s.status} data-tone="accent" role="status">
                  {t["pay.status.pending_title"]}
                  <p>{t["pay.status.pending_text"]}</p>
                </div>
              ) : rejected ? (
                <div className={s.status} data-tone="danger" role="status">
                  {t["pay.status.rejected_title"]}
                  {rejected.rejectMessage ? <p style={{ whiteSpace: "pre-wrap" }}>{rejected.rejectMessage}</p> : null}
                </div>
              ) : inv.status === "overdue" ? (
                <div className={s.status} data-tone="danger" role="status">
                  {fmt(t["pay.status.overdue_title"], { date: fmtDay(inv.dueDate) })}
                  <p>{t["pay.status.overdue_text"]}</p>
                </div>
              ) : inv.status === "partially_paid" ? (
                <div className={s.status} role="status">
                  {fmt(t["pay.status.partial"], { amount: money(due) })}
                </div>
              ) : null}
            </section>

            {open && methods.length ? (
              <section className={`${s.card} ${s.noprint}`} aria-labelledby="how-h">
                <h2 id="how-h" className={s.cardTitle}>
                  {t["pay.how.title"]}
                  {sample ? <span className={s.sample}>{t["pay.how.sample"]}</span> : null}
                </h2>
                <p style={{ margin: "0 0 20px" }}>{around(t["pay.how.reference"], "number", <strong>{inv.number}</strong>)}</p>
                <MethodTabs methods={methods} labels={labels} />
              </section>
            ) : null}
            {open && !methods.length ? (
              <section className={`${s.card} ${s.noprint}`}>
                <p style={{ margin: 0 }}>
                  {around(t["pay.how.no_methods"], "email", <a href={`mailto:${SITE.email}`}>{SITE.email}</a>, { currency: inv.currency })}
                </p>
              </section>
            ) : null}

            {canSend ? (
              <section className={`${s.card} ${s.noprint}`} aria-labelledby="proof-h" id="proof">
                <h2 id="proof-h" className={s.cardTitle}>
                  {pending.length ? t["pay.proof.title_again"] : t["pay.proof.title"]}
                </h2>
                <p style={{ margin: "0 0 20px", color: "var(--ink2)" }}>{t["pay.proof.lead"]}</p>
                <ProofForm
                  refCode={ref}
                  methods={methods}
                  amount={formatMinor(due, inv.currency)}
                  currency={inv.currency}
                  today={dhakaDay()}
                  labels={labels}
                />
              </section>
            ) : null}
          </div>

          <aside className={`${s.col} ${s.noprint}`} aria-label={t["pay.safe.title"]}>
            <section className={`pastel ${s.card} ${s.safe}`} style={pastel(3)}>
              <h2 className={s.cardTitle}>{t["pay.safe.title"]}</h2>
              <p style={{ margin: "0 0 18px" }}>{t["pay.safe.lead"]}</p>
              <ul>
                {safeTips(t).map((x) => (
                  <li key={x.t}>
                    <b>{x.t}</b>
                    <span>{x.s}</span>
                  </li>
                ))}
              </ul>
            </section>
            <p className={s.hint} style={{ margin: 0 }}>
              {t["pay.questions"]} <a href={`mailto:${SITE.email}`}>{SITE.email}</a>
            </p>
          </aside>
        </div>
      </div>
    </section>
  );
}

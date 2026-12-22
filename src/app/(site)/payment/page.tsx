import type { Metadata } from "next";
import { HeroArt } from "@/components/tech/hero-art";
import { SITE } from "@/lib/site";
import { getStrings } from "@/modules/site/site-queries";
import { fmt, pick } from "@/modules/site/strings";
import { PAY_CLIENT_KEYS } from "../pay/[ref]/pay-labels";
import s from "../pay/pay.module.css";
import { PaymentDetails } from "./payment-client";

/**
 * Private payment-methods page, shared by the owner with people who pay without an invoice.
 * Never linked, never in the sitemap or llms.txt, and not in robots.txt (that would advertise
 * it). noindex via metadata and the X-Robots-Tag header (next.config.ts). Rendered per request,
 * so the response is `private, no-store`. The HTML carries no account details: they load
 * through a bot-checked server action (modules/payments/payment-actions.ts).
 */
export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getStrings();
  return {
    title: t["payment.meta_title"],
    robots: { index: false, follow: false, nocache: true, googleBot: { index: false, follow: false, noarchive: true } },
    referrer: "no-referrer",
  };
}

export default async function PaymentPage() {
  const t = await getStrings();
  const email = <a href={`mailto:${SITE.email}`}>{SITE.email}</a>;
  const [afterBefore, afterRest = ""] = t["payment.after"].split("{email}");
  // Site editor → Texts → Payment page → "Drawing beside the heading".
  const art = t["payment.art"] !== "hide";
  return (
    <section className="bgp hero" aria-labelledby="payment-h">
      <div className="w">
        <div className={art ? "htop has-art" : undefined}>
          <div className="hcopy">
            <h1 id="payment-h" className="h1" style={{ maxWidth: "14ch", fontSize: "clamp(44px, 7vw, 96px)" }}>
              {t["payment.hero"]}
            </h1>
            <p className="lead" style={{ margin: 0, maxWidth: "52ch" }}>
              {t["payment.lead"]}
            </p>
          </div>
          {art ? (
            <div className="hart">
              <HeroArt kind="payment" />
            </div>
          ) : null}
        </div>
        <div className={s.col} style={{ maxWidth: 760, marginTop: "clamp(40px, 5vw, 64px)" }}>
          <section className={s.card} aria-labelledby="payment-how">
            <h2 id="payment-how" className={s.cardTitle}>
              {t["payment.title"]}
            </h2>
            <PaymentDetails
              labels={{
                reveal: t["payment.reveal"],
                loading: t["payment.loading"],
                none: fmt(t["payment.none"], { email: SITE.email }),
                error: t["form.common.err.generic"],
              }}
              payLabels={pick(t, [...PAY_CLIENT_KEYS])}
            />
          </section>
          <p className={s.hint} style={{ margin: 0 }}>
            {afterBefore}
            {email}
            {afterRest}
          </p>
        </div>
      </div>
    </section>
  );
}

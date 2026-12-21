import type { Metadata } from "next";
import Link from "next/link";
import { pastel } from "@/components/ui/pastel";
import { pageMetadata } from "@/lib/seo/metadata";
import { SITE } from "@/lib/site";
import s from "./pay.module.css";

export const metadata: Metadata = pageMetadata({
  title: "Pay an invoice",
  description: "How to pay a shakilxvs invoice: open the pay link from your invoice email, pick a method and upload your proof.",
  path: "/pay",
});

export default function PayIndex() {
  return (
    <section className="bgp hero" aria-labelledby="pay-h">
      <div className="w">
        <h1 id="pay-h" className="h1" style={{ maxWidth: "12ch", fontSize: "clamp(44px, 7vw, 96px)" }}>
          <span className="lnw">
            <span className="ln">Pay an invoice.</span>
          </span>
        </h1>
        <p className="lead" style={{ marginTop: 28 }}>
          Every invoice comes with its own pay link. Open it from the email we sent you.
        </p>
        <div className={s.grid}>
          <section className={s.card} aria-labelledby="pay-how">
            <h2 id="pay-how" className={s.cardTitle}>
              How it works
            </h2>
            <ol style={{ margin: 0, paddingLeft: 22, lineHeight: 1.9 }}>
              <li>Open the pay link in your invoice email.</li>
              <li>Pick a method: bank transfer, Wise, Payoneer, bKash or Nagad.</li>
              <li>Send the amount with the invoice number as the reference.</li>
              <li>Upload your receipt on the same page.</li>
              <li>We check our account and email you a receipt.</li>
            </ol>
          </section>
          <aside className={`pastel ${s.card}`} style={pastel(3)} aria-label="Lost the link?">
            <h2 className={s.cardTitle}>Lost the link?</h2>
            <p style={{ margin: "0 0 18px" }}>Write to us with your invoice number and we&apos;ll send it again.</p>
            <a className="btn bp" href={`mailto:${SITE.email}`}>
              {SITE.email}
            </a>
            <p style={{ margin: "18px 0 0" }}>
              Starting something new? <Link href="/contact">Tell us about it</Link>.
            </p>
          </aside>
        </div>
      </div>
    </section>
  );
}

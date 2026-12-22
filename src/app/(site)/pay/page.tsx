import type { Metadata } from "next";
import Link from "next/link";
import { pastel } from "@/components/ui/pastel";
import { pageMetadata } from "@/lib/seo/metadata";
import { SITE } from "@/lib/site";
import { getStrings } from "@/modules/site/site-queries";
import s from "./pay.module.css";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getStrings();
  return pageMetadata({ title: t["pay.meta_title"], description: t["pay.index.meta_description"], path: "/pay" });
}

/** How to pay an invoice. Words from Admin → Texts (defaults: today's copy). */
export default async function PayIndex() {
  const t = await getStrings();
  const steps = [t["pay.index.step1"], t["pay.index.step2"], t["pay.index.step3"], t["pay.index.step4"], t["pay.index.step5"]];
  return (
    <section className="bgp hero" aria-labelledby="pay-h">
      <div className="w">
        <h1 id="pay-h" className="h1" style={{ maxWidth: "12ch", fontSize: "clamp(44px, 7vw, 96px)" }}>
          <span className="lnw">
            <span className="ln">{t["pay.index.title"]}</span>
          </span>
        </h1>
        <p className="lead" style={{ marginTop: 28 }}>
          {t["pay.index.lead"]}
        </p>
        <div className={`${s.grid} ${s.even}`}>
          <section className={s.card} aria-labelledby="pay-how">
            <h2 id="pay-how" className={s.cardTitle}>
              {t["pay.index.how_title"]}
            </h2>
            <ol style={{ margin: 0, paddingLeft: 22, lineHeight: 1.9 }}>
              {steps.map((x, i) => (
                <li key={i}>{x}</li>
              ))}
            </ol>
          </section>
          <aside className={`pastel ${s.card}`} style={pastel(3)} aria-label={t["pay.index.lost_title"]}>
            <h2 className={s.cardTitle}>{t["pay.index.lost_title"]}</h2>
            <p style={{ margin: "0 0 18px" }}>{t["pay.index.lost_text"]}</p>
            <a className="btn bp" href={`mailto:${SITE.email}`}>
              {SITE.email}
            </a>
            <p style={{ margin: "18px 0 0" }}>
              {t["pay.index.new_project"]} <Link href="/contact">{t["pay.index.new_project_link"]}</Link>.
            </p>
          </aside>
        </div>
      </div>
    </section>
  );
}

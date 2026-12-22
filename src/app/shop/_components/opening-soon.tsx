import { ParcelsDrawing } from "@/components/tech/glyphs";
import { siteUrl } from "@/lib/site-url";
import { getStrings } from "@/modules/site/site-queries";
import s from "../shop.module.css";

/** What every /shop page shows while the admin switch is off. No product, price or link leaks. Words from Admin → Texts. */
export async function OpeningSoon() {
  const t = await getStrings();
  return (
    <section className={`w art ${s.soon}`} aria-labelledby="soon-h">
      <div className={s.soonCopy}>
        <h1 id="soon-h" className="h2">
          {t["shop.soon.title"]}
        </h1>
        <p className="lead">{t["shop.soon.lead"]}</p>
        <a href={siteUrl()} className="btn bs">
          {t["shop.soon.cta"]}
        </a>
      </div>
      <ParcelsDrawing className="artd" />
    </section>
  );
}

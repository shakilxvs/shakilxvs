import type { Metadata } from "next";
import { closedMetadata, shopMetadata } from "@/modules/shop/display";
import { getShopVisible } from "@/modules/shop/queries";
import { getStrings } from "@/modules/site/site-queries";
import { pick } from "@/modules/site/strings";
import { TRACK_KEYS } from "../_components/labels";
import { OpeningSoon } from "../_components/opening-soon";
import s from "../shop.module.css";
import { TrackForm } from "./track-form";
import { TrackHelp } from "./track-help";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getStrings();
  if (!(await getShopVisible())) return closedMetadata(t);
  return shopMetadata({ title: t["shop.track.title"], description: t["shop.track.meta_description"], path: "/orders", noindex: true });
}

export default async function TrackPage() {
  if (!(await getShopVisible())) return <OpeningSoon />;
  const t = await getStrings();
  return (
    <section className={`w ${s.page}`} aria-labelledby="tr-h">
      <div className={s.pageHead}>
        <h1 id="tr-h" className={s.title}>
          {t["shop.track.title"]}
        </h1>
        <p className="lead">{t["shop.track.lead"]}</p>
      </div>
      <div className={s.trackGrid}>
        <TrackForm labels={pick(t, [...TRACK_KEYS])} />
        <TrackHelp t={t} />
      </div>
    </section>
  );
}

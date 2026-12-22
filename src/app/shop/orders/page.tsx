import type { Metadata } from "next";
import { CLOSED_METADATA, shopMetadata } from "@/modules/shop/display";
import { getShopEnabled } from "@/modules/shop/queries";
import { OpeningSoon } from "../_components/opening-soon";
import s from "../shop.module.css";
import { TrackForm } from "./track-form";

export async function generateMetadata(): Promise<Metadata> {
  if (!(await getShopEnabled())) return CLOSED_METADATA;
  return shopMetadata({ title: "Track an order", description: "Check the status of a shakilxvs shop order.", path: "/orders", noindex: true });
}

export default async function TrackPage() {
  if (!(await getShopEnabled())) return <OpeningSoon />;
  return (
    <section className={`w ${s.page} ${s.narrow}`} aria-labelledby="tr-h">
      <h1 id="tr-h" className={s.title}>
        Track an order
      </h1>
      <p className="lead">Use the order number from your confirmation email and the email or phone you ordered with.</p>
      <TrackForm />
    </section>
  );
}

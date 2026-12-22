import type { Metadata } from "next";
import Link from "next/link";
import { requireAdmin } from "@/modules/admin/context";
import { BroadcastForm } from "../../forms";
import { audienceOptions } from "../audience-options";

export const metadata: Metadata = { title: "New broadcast" };

export default async function Page() {
  const { db } = await requireAdmin("/admin/email/broadcasts/new");
  const audiences = await audienceOptions(db);
  return (
    <section className="a-card" aria-labelledby="nb-h" style={{ maxWidth: 860 }}>
      <div className="a-card-h">
        <h2 id="nb-h">New broadcast</h2>
        <Link href="/admin/email/broadcasts">All broadcasts</Link>
      </div>
      <div className="a-card-b">
        <BroadcastForm draft={{ subject: "", preview: "", bodyMarkdown: "", ctaLabel: "", ctaUrl: "", audiences: ["subscribers"] }} audiences={audiences} />
      </div>
    </section>
  );
}

import type { Metadata } from "next";
import Link from "next/link";
import { requireRole } from "@/lib/auth/guard";

export const metadata: Metadata = { title: "Work" };

export default async function Page() {
  await requireRole("team", "/hub/work");
  return (
    <section className="hb-card" aria-labelledby="w-h" style={{ maxWidth: 720 }}>
      <h1 id="w-h" className="h2">
        Work
      </h1>
      <p className="lead" style={{ margin: "12px 0 20px" }}>
        Your tasks and projects move here when XVSTask joins the hub. Until then, assignments come to you directly.
      </p>
      <Link href="/hub" className="btn bs">
        Back to the hub
      </Link>
    </section>
  );
}

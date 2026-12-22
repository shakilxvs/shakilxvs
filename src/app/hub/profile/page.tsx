import type { Metadata } from "next";
import Link from "next/link";
import { requireRole } from "@/lib/auth/guard";
import { getDb } from "@/lib/db";
import { mediaConfig } from "@/modules/media/config";
import { editableProfile, getMemberProfile } from "@/modules/people/hub";
import { featurableProjects } from "@/modules/portfolio/queries";
import { ProfileForm } from "./profile-form";

export const metadata: Metadata = { title: "Your profile" };

export default async function Page({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const session = await requireRole("team", "/hub/profile");
  const sp = await searchParams;
  const [me, work] = await Promise.all([getMemberProfile(getDb(), session.user.id), featurableProjects()]);
  return (
    <div style={{ maxWidth: 760, display: "flex", flexDirection: "column", gap: 20 }}>
      <Link href="/hub">← Hub</Link>
      <div>
        <h1 className="h2">{sp.welcome ? "Welcome to the team" : "Your profile"}</h1>
        <p className="lead" style={{ margin: "10px 0 0" }}>
          {me?.approvedAt ? "Changes go live after the owner approves them." : "Fill this in, then send it for approval. Nothing is public until it's approved."}
        </p>
      </div>
      {!me ? (
        <p className="hb-card">No team profile is linked to this account yet. Ask the owner to link one.</p>
      ) : (
        <>
          {me.pendingAt ? (
            <p className="hb-banner" role="status">
              Waiting for approval since {new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "Asia/Dhaka" }).format(me.pendingAt)}. You can still edit and send again.
            </p>
          ) : me.pendingProfile && me.reviewNote ? (
            <p className="hb-banner" role="status">
              The owner asked for changes: {me.reviewNote}
            </p>
          ) : null}
          <section className="hb-card">
            <ProfileForm v={editableProfile(me)} uploads={mediaConfig().uploads} approved={Boolean(me.approvedAt)} work={work.map((w) => ({ slug: w.slug, title: w.title }))} />
          </section>
        </>
      )}
    </div>
  );
}

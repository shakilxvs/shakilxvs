import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { PageHead, fmtDate } from "@/components/admin/ui";
import { requireAdmin } from "@/modules/admin/context";
import { adminGetLogPost, toLocalInput } from "@/modules/log/admin";
import { LogForm } from "../log-form";

export const metadata: Metadata = { title: "Edit LogBook post" };

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { db } = await requireAdmin(`/admin/log/${id}`);
  const r = await adminGetLogPost(db, id);
  if (!r) notFound();
  return (
    <>
      <PageHead title={r.title || "Untitled post"} lead={`/log/${r.slug}`} />
      <LogForm
        key={r.updatedAt.toISOString()}
        v={{
          id: r.id,
          status: r.status,
          updatedAt: fmtDate(r.updatedAt, true),
          slug: r.slug,
          type: r.type,
          title: r.title,
          caption: r.caption,
          postedAt: toLocalInput(r.postedAt),
          place: r.place ?? "",
          media: r.media,
          src: r.src ?? "",
          duration: r.duration ?? "",
          tags: r.tags,
          featured: r.featured,
          sample: r.sample,
        }}
      />
    </>
  );
}

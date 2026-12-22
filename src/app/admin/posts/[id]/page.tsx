import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { PageHead, fmtDate } from "@/components/admin/ui";
import { requireAdmin } from "@/modules/admin/context";
import { adminGetPost } from "@/modules/blog/admin";
import { adminPracticeOptions } from "@/modules/projects/admin";
import { PostForm } from "../post-form";

export const metadata: Metadata = { title: "Edit insight" };

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { db } = await requireAdmin(`/admin/posts/${id}`);
  const r = await adminGetPost(db, id);
  if (!r) notFound();
  const practices = await adminPracticeOptions(db, r.practice);
  return (
    <>
      <PageHead title={r.title} lead={`/insights/${r.slug}`} />
      <PostForm
        key={r.updatedAt.toISOString()}
        practices={practices}
        v={{
          id: r.id,
          seo: r.seo,
          status: r.status,
          updatedAt: fmtDate(r.updatedAt, true),
          title: r.title,
          slug: r.slug,
          excerpt: r.excerpt,
          practice: r.practice,
          tags: r.tags,
          body: r.body,
          cover: r.cover,
          author: r.author,
          readMinutes: r.readMinutes,
          publishedOn: r.publishedOn ?? "",
          revisedOn: r.revisedOn ?? "",
        }}
      />
    </>
  );
}

import type { Metadata } from "next";
import { PageHead } from "@/components/admin/ui";
import { requireAdmin } from "@/modules/admin/context";
import { adminPracticeOptions } from "@/modules/projects/admin";
import { PostForm } from "../post-form";

export const metadata: Metadata = { title: "New insight" };

export default async function Page() {
  const { db } = await requireAdmin("/admin/posts/new");
  const practices = await adminPracticeOptions(db);
  return (
    <>
      <PageHead title="New insight" lead="Starts as a draft. Publish when it is ready." />
      <PostForm
        practices={practices}
        v={{
          id: "",
          title: "",
          slug: "",
          excerpt: "",
          practice: practices[0]?.value ?? "",
          tags: [],
          body: "",
          cover: null,
          author: "shakil",
          readMinutes: 0,
          publishedOn: "",
          revisedOn: "",
        }}
      />
    </>
  );
}

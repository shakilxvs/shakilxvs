import type { Metadata } from "next";
import { PageHead } from "@/components/admin/ui";
import { requireAdmin } from "@/modules/admin/context";
import { LogForm } from "../log-form";

export const metadata: Metadata = { title: "New LogBook post" };

export default async function Page() {
  await requireAdmin("/admin/log/new");
  return (
    <>
      <PageHead title="New LogBook post" lead="Starts as a draft. Publish when it is ready." />
      <LogForm
        v={{
          id: "",
          slug: "",
          type: "photo",
          title: "",
          caption: "",
          postedAt: "",
          place: "",
          media: null,
          src: "",
          duration: "",
          tags: [],
          featured: false,
          sample: false,
        }}
      />
    </>
  );
}

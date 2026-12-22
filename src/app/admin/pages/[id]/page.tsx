import { notFound, redirect } from "next/navigation";
import { requireAdmin } from "@/modules/admin/context";
import { dbGetPage } from "@/modules/site/pages-repo";

/** Old page-editor address: pages are edited in the site editor now. */
export default async function Page({ params }: PageProps<"/admin/pages/[id]">) {
  const { id } = await params;
  const { db } = await requireAdmin(`/admin/pages/${id}`);
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const page = await dbGetPage(db, id);
  if (!page) notFound();
  redirect(`/admin/editor?page=${encodeURIComponent(page.slug)}`);
}

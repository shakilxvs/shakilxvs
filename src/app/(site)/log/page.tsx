import type { Metadata } from "next";
import { CmsPage, cmsMetadata } from "@/modules/site/cms-page";
import { renderers } from "@/modules/site/sections/log.render";

export async function generateMetadata(): Promise<Metadata> {
  const meta = await cmsMetadata("log", {
    title: "LogBook",
    description: "Shakil Ahmed's LogBook: photos, clips, notes and voice memos from days off the clock.",
    path: "/log",
  });
  // A profile page in Open Graph terms, as before.
  return { ...meta, openGraph: { ...meta.openGraph, type: "profile" } };
}

/** LogBook: labels come from the page builder (Admin → Pages → LogBook); posts from LogBook. */
export default function LogPage() {
  return <CmsPage slug="log" renderers={renderers} />;
}

import type { Metadata } from "next";
import { CmsPage, cmsMetadata } from "@/modules/site/cms-page";
import { renderers } from "@/modules/site/sections/insights.render";

export function generateMetadata(): Promise<Metadata> {
  return cmsMetadata("insights", {
    title: "Insights",
    description: "Plain notes on building software, commerce and growth. What we learn on real projects, written down.",
    path: "/insights",
  });
}

/** Insights index: copy and order come from the page builder (Admin → Pages → Insights). */
export default function InsightsPage() {
  return <CmsPage slug="insights" renderers={renderers} />;
}

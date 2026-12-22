import type { Metadata } from "next";
import { CmsPage, cmsMetadata } from "@/modules/site/cms-page";
import { renderers } from "@/modules/site/sections/team.render";

export function generateMetadata(): Promise<Metadata> {
  return cmsMetadata("team", {
    title: "Team",
    description: "The people behind shakilxvs. Led by Shakil Ahmed in Dhaka, working with clients worldwide.",
    path: "/team",
  });
}

/** Team: sections, copy and order come from the page builder (Admin → Pages → Team). */
export default function TeamPage() {
  return <CmsPage slug="team" renderers={renderers} />;
}

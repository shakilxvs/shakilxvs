import type { Metadata } from "next";
import { WorkApp, type SearchParams } from "@/components/work/work-app";
import { workContext } from "@/modules/work/context";

export const metadata: Metadata = { title: "Tasks" };

/** Members' task workspace (XVSTask's replacement). The owner can use it too. */
export default async function Page({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const actor = await workContext("/hub/work");
  return <WorkApp actor={actor} area="hub" searchParams={await searchParams} />;
}

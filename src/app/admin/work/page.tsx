import type { Metadata } from "next";
import { WorkApp, type SearchParams } from "@/components/work/work-app";
import { ownerContext } from "@/modules/work/context";

export const metadata: Metadata = { title: "Tasks" };

/** The owner's view of Work: every business plus team access, activity and notifications. */
export default async function Page({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const actor = await ownerContext("/admin/work");
  return <WorkApp actor={actor} area="admin" searchParams={await searchParams} />;
}

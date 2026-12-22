import type { Metadata } from "next";
import { PageHead } from "@/components/admin/ui";
import { requireAdmin } from "@/modules/admin/context";
import { InviteMemberForm } from "../lifecycle-forms";

export const metadata: Metadata = { title: "Invite a team member" };

export default async function Page() {
  await requireAdmin("/admin/people/invite");
  return (
    <>
      <PageHead
        title="Invite a team member"
        lead="They get a single-use link by email (valid 72 hours). They set a password, fill in their profile and send it to you. Nothing is public until you approve it."
      />
      <InviteMemberForm />
    </>
  );
}

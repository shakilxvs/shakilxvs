import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { PageHead, fmtDate } from "@/components/admin/ui";
import { requireAdmin } from "@/modules/admin/context";
import { adminGetPerson } from "@/modules/people/admin";
import { DISCIPLINES } from "@/modules/people/content";
import { PersonForm } from "../person-form";

export const metadata: Metadata = { title: "Edit team member" };

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { db } = await requireAdmin(`/admin/people/${id}`);
  const r = await adminGetPerson(db, id);
  if (!r) notFound();
  const disciplines = DISCIPLINES.map((d) => ({ value: d.slug, label: d.name }));
  // Keep a discipline that is no longer in the list selectable, so a save does not silently change it.
  if (!disciplines.some((d) => d.value === r.discipline)) disciplines.push({ value: r.discipline, label: r.discipline });
  return (
    <>
      <PageHead title={r.name} lead={r.placeholder ? "Placeholder slot" : `/team/${r.handle}`} />
      <PersonForm
        key={r.updatedAt.toISOString()}
        disciplines={disciplines}
        v={{
          id: r.id,
          savedStatus: r.status,
          savedVisibility: r.visibility,
          updatedAt: fmtDate(r.updatedAt, true),
          name: r.name,
          handle: r.handle,
          role: r.role,
          discipline: r.discipline,
          location: r.location,
          bio: r.bio,
          bioIsDraft: r.bioIsDraft,
          focus: r.focus,
          focusIsDraft: r.focusIsDraft,
          photo: r.photo,
          socials: r.socials,
          isFounder: r.isFounder,
          placeholder: r.placeholder,
          visibility: r.visibility,
          status: r.status,
          joinedOn: r.joinedOn ?? "",
          leftOn: r.leftOn ?? "",
        }}
      />
    </>
  );
}

import type { Metadata } from "next";
import { PageHead } from "@/components/admin/ui";
import { requireAdmin } from "@/modules/admin/context";
import { DISCIPLINES } from "@/modules/people/content";
import { featurableProjects } from "@/modules/portfolio/queries";
import { PersonForm } from "../person-form";

export const metadata: Metadata = { title: "New team member" };

export default async function Page() {
  await requireAdmin("/admin/people/new");
  const work = await featurableProjects();
  return (
    <>
      <PageHead title="New team member" lead="Starts hidden. Set the visibility to Public or Unlisted when the profile is ready." />
      <PersonForm
        disciplines={DISCIPLINES.map((d) => ({ value: d.slug, label: d.name }))}
        work={work.map((w) => ({ slug: w.slug, title: w.title }))}
        v={{
          id: "",
          name: "",
          handle: "",
          role: "",
          discipline: DISCIPLINES[0].slug,
          location: "",
          bio: "",
          bioIsDraft: false,
          focus: [],
          focusIsDraft: false,
          skills: [],
          technologies: [],
          experience: [],
          projects: [],
          photo: null,
          socials: [],
          isFounder: false,
          sample: false,
          visibility: "hidden",
          status: "active",
          alumni: false,
          joinedOn: "",
          leftOn: "",
        }}
      />
    </>
  );
}

import type { FormFieldDef } from "./form-schema";

/**
 * Starting points for a role's application form (client-safe). Picking one replaces the
 * questions in the builder; nothing is saved until the owner saves.
 */
export type FormTemplate = { id: string; name: string; description: string; fields: FormFieldDef[] };

const q = (f: Partial<FormFieldDef> & Pick<FormFieldDef, "key" | "type" | "label">): FormFieldDef => ({
  help: "",
  required: false,
  options: [],
  config: {},
  ...f,
});

export const FORM_TEMPLATES: FormTemplate[] = [
  {
    id: "standard",
    name: "Standard",
    description: "CV, a link, where they are, when they can start and a short note.",
    fields: [
      q({ key: "phone", type: "phone", label: "Phone number", required: true }),
      q({ key: "location", type: "text", label: "City and country", required: true, config: { maxLength: 120 } }),
      q({ key: "cv", type: "file", label: "CV", help: "Only the hiring team can open it.", required: true, config: { types: ["pdf", "word"], maxMb: 10, maxFiles: 1 } }),
      q({ key: "portfolio", type: "url", label: "Portfolio, GitHub or LinkedIn" }),
      q({ key: "start-date", type: "date", label: "Earliest start date" }),
      q({ key: "note", type: "textarea", label: "Why this role?", help: "A few lines is plenty.", config: { maxLength: 4000 } }),
    ],
  },
  {
    id: "creative",
    name: "Creative role",
    description: "Portfolio first: your best work, tools, experience and pay expectations.",
    fields: [
      q({ key: "your-work", type: "section", label: "Your work", help: "Show us a few things you made and tell us your part in them." }),
      q({ key: "portfolio", type: "url", label: "Portfolio link", required: true, config: { placeholder: "https://" } }),
      q({
        key: "samples",
        type: "file",
        // Not "Work samples": public pages never say "sample" (tests/e2e/public-no-sample.spec.ts).
        label: "Your best work",
        help: "Up to five pieces you are proud of.",
        config: { types: ["images", "pdf", "zip"], maxMb: 10, maxFiles: 5 },
      }),
      q({
        key: "tools",
        type: "multiselect",
        label: "Tools you use",
        options: ["Figma", "Photoshop", "Illustrator", "Canva", "CapCut", "Premiere Pro", "After Effects"],
      }),
      q({ key: "experience", type: "dropdown", label: "Years of experience", required: true, options: ["Less than 1", "1 to 2", "3 to 5", "More than 5"] }),
      q({ key: "about-you", type: "section", label: "About you" }),
      q({ key: "location", type: "text", label: "City and country", required: true, config: { maxLength: 120 } }),
      q({ key: "expected-pay", type: "text", label: "Expected pay", config: { maxLength: 80, placeholder: "e.g. per month or per project" } }),
      q({ key: "cv", type: "file", label: "CV", help: "Only the hiring team can open it.", config: { types: ["pdf", "word"], maxMb: 10, maxFiles: 1 } }),
      q({ key: "referred", type: "yesno", label: "Did someone refer you?" }),
      q({ key: "referrer", type: "text", label: "Who referred you?", config: { maxLength: 120, showIf: { field: "referred", op: "is", value: "Yes" } } }),
      q({ key: "why-you", type: "textarea", label: "Why you?", required: true, config: { maxLength: 2000 } }),
    ],
  },
  {
    id: "blank",
    name: "Blank",
    description: "Only name, email and the privacy notice. Add your own questions.",
    fields: [],
  },
];

import type { FieldConfig, FieldType } from "@/lib/db/schema";
import { MAX_FILE_MB, choiceLook } from "@/modules/recruitment/form-schema";

/**
 * The builder's field kinds, in the owner's words. A kind is a stored type plus, for choice
 * questions, how it looks: "Radio buttons" and "Choice buttons" are both a single choice.
 */
export type Kind = {
  id: string;
  type: FieldType;
  look?: "list" | "buttons" | "dropdown";
  label: string;
  use: string;
  /** 24px stroke icon path. */
  icon: string;
  group: "Text and numbers" | "Choices" | "Files and consent" | "Layout";
};

export const KINDS: Kind[] = [
  { id: "text", type: "text", label: "Short text", use: "One line: a name, city or job title", icon: "M4 7h16M4 12h10", group: "Text and numbers" },
  { id: "textarea", type: "textarea", label: "Long text", use: "Paragraphs: a cover note or longer answer", icon: "M4 6h16M4 10h16M4 14h16M4 18h9", group: "Text and numbers" },
  { id: "email", type: "email", label: "Email", use: "An email address, checked", icon: "M4 6h16v12H4zM4 7l8 6 8-6", group: "Text and numbers" },
  { id: "phone", type: "phone", label: "Phone", use: "A phone number, checked", icon: "M7 3h10v18H7zM11 18h2", group: "Text and numbers" },
  { id: "number", type: "number", label: "Number", use: "A number, with limits if you like", icon: "M9 4 7 20M17 4l-2 16M4 9h16M3 15h16", group: "Text and numbers" },
  { id: "money", type: "money", label: "Money", use: "An amount with currency and how often: salary, rate", icon: "M3 6h18v12H3zM12 12m-2.5 0a2.5 2.5 0 1 0 5 0a2.5 2.5 0 1 0-5 0M6.5 9.5v5M17.5 9.5v5", group: "Text and numbers" },
  { id: "date", type: "date", label: "Date", use: "A date, from a calendar", icon: "M4 6h16v14H4zM4 10h16M8 3v4M16 3v4", group: "Text and numbers" },
  { id: "url", type: "url", label: "Link", use: "A web link: portfolio, LinkedIn", icon: "M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1", group: "Text and numbers" },
  { id: "address", type: "address", label: "Address", use: "Street, city, region, postcode and country", icon: "M12 21s-7-6.2-7-11.5a7 7 0 0 1 14 0C19 14.8 12 21 12 21zM12 9.5m-2.5 0a2.5 2.5 0 1 0 5 0a2.5 2.5 0 1 0-5 0", group: "Text and numbers" },
  { id: "radio", type: "select", look: "list", label: "Radio buttons", use: "Pick one, as a list", icon: "M6 7m-2.5 0a2.5 2.5 0 1 0 5 0a2.5 2.5 0 1 0-5 0M12 7h8M6 17m-2.5 0a2.5 2.5 0 1 0 5 0a2.5 2.5 0 1 0-5 0M12 17h8", group: "Choices" },
  { id: "checkboxes", type: "multiselect", look: "list", label: "Checkboxes", use: "Pick any number, as a list", icon: "M4 5h6v6H4zM14 8h6M4 14h6v6H4zM14 17h6M5.5 8l1.5 1.5L9.5 6", group: "Choices" },
  { id: "buttons", type: "select", look: "buttons", label: "Choice buttons", use: "Pick one, shown as buttons", icon: "M2 9h9v6H2zM13 9h9v6h-9z", group: "Choices" },
  { id: "multibuttons", type: "multiselect", look: "buttons", label: "Multi-choice buttons", use: "Pick several, shown as buttons", icon: "M2 9h9v6H2zM13 9h9v6h-9zM4.5 12l1.5 1.5 3-3", group: "Choices" },
  { id: "dropdown", type: "dropdown", label: "Dropdown", use: "Pick one from a longer list", icon: "M4 6h16v12H4zM14 11l2 2 2-2", group: "Choices" },
  { id: "multidropdown", type: "multiselect", look: "dropdown", label: "Multi-select dropdown", use: "Pick several from a longer list", icon: "M4 4h16v8H4zM14 7l2 2 2-2M4 16h7v4H4zM13 16h7v4h-7z", group: "Choices" },
  { id: "yesno", type: "yesno", label: "Yes or no", use: "A simple yes or no", icon: "M5 12l4 4 10-10", group: "Choices" },
  { id: "rating", type: "rating", label: "Rating scale", use: "A scale, like 1 to 5 or 0 to 10", icon: "M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1L3.2 9.5l6.1-.9z", group: "Choices" },
  { id: "file", type: "file", label: "File upload", use: "CVs, portfolios, work samples", icon: "M12 16V4M7 9l5-5 5 5M4 16v3a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-3", group: "Files and consent" },
  { id: "consent", type: "consent", label: "Consent checkbox", use: "One box to tick, e.g. “I can work weekends”", icon: "M5 5h14v14H5zM8.5 12l2.5 2.5 4.5-5", group: "Files and consent" },
  { id: "section", type: "section", label: "Section heading", use: "A heading, with a line of text, to split the form", icon: "M5 5h14M5 10h14M5 15h8", group: "Layout" },
  { id: "note", type: "note", label: "Text block", use: "A paragraph of instructions, no answer", icon: "M10 4v16M15 4v16M18 4H9.5a4 4 0 0 0 0 8H10", group: "Layout" },
];

export const KIND_GROUPS = ["Text and numbers", "Choices", "Files and consent", "Layout"] as const;

const byId = new Map(KINDS.map((k) => [k.id, k]));
export const kindById = (id: string) => byId.get(id) ?? KINDS[0];

/** The kind a question is, from its type and look. */
export function kindOf(r: { type: FieldType; config?: FieldConfig }): Kind {
  if (r.type === "select" || r.type === "multiselect") {
    const look = choiceLook(r);
    return KINDS.find((k) => k.type === r.type && k.look === look) ?? KINDS.find((k) => k.type === r.type)!;
  }
  return KINDS.find((k) => k.type === r.type) ?? KINDS[0];
}

export const kindLabel = (r: { type: FieldType; config?: FieldConfig }) => kindOf(r).label;

/** A card's title: the question, a text block's first words, or what is missing. */
export function cardTitle(r: { type: FieldType; label: string; help: string }): string {
  if (r.type === "note") {
    const text = r.help.trim().replace(/\s+/g, " ");
    return text ? (text.length > 70 ? `${text.slice(0, 68)}…` : text) : "Empty text block";
  }
  return r.label.trim() || (r.type === "section" ? "Untitled heading" : "Untitled question");
}

/** A new field of a kind, ready to edit. */
export function starter(kindId: string): { type: FieldType; label: string; options: string[]; config: FieldConfig } {
  const k = kindById(kindId);
  const look = k.look && k.type !== "dropdown" ? { look: k.look } : {};
  switch (k.type) {
    case "select":
    case "dropdown":
    case "multiselect":
      return { type: k.type, label: "", options: ["Option 1", "Option 2"], config: look };
    case "file":
      return { type: k.type, label: "", options: [], config: { types: ["pdf", "word"], maxMb: MAX_FILE_MB, maxFiles: 1 } };
    case "rating":
      return { type: k.type, label: "", options: [], config: { min: 1, max: 5 } };
    case "money":
      return { type: k.type, label: "", options: [], config: { currencies: ["BDT"], periods: ["month"] } };
    case "note":
      return { type: k.type, label: "Text block", options: [], config: {} };
    default:
      return { type: k.type, label: "", options: [], config: {} };
  }
}

/** Types the placeholder setting applies to. */
export const HAS_PLACEHOLDER: readonly FieldType[] = ["text", "textarea", "email", "phone", "url", "number", "dropdown", "money"];
/** Types that can sit half-width next to another question. */
export const CAN_BE_HALF: readonly FieldType[] = ["text", "email", "phone", "url", "number", "date", "dropdown", "select", "multiselect", "yesno", "consent", "rating", "money"];

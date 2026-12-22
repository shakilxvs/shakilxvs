import type { FieldConfig, FieldType } from "@/lib/db/schema";
import { FIELD_TYPE_LABELS, MAX_FILE_MB } from "@/modules/recruitment/form-schema";

/** The palette: every field type with a one-line use and a 24px stroke icon. Order is the palette's. */
export const PALETTE: { type: FieldType; use: string; icon: string }[] = [
  { type: "text", use: "One line: a name, city or job title", icon: "M4 7h16M4 12h10" },
  { type: "textarea", use: "Paragraphs: a cover note or longer answer", icon: "M4 6h16M4 10h16M4 14h16M4 18h9" },
  { type: "email", use: "An email address, checked", icon: "M4 6h16v12H4zM4 7l8 6 8-6" },
  { type: "phone", use: "A phone number, checked", icon: "M7 3h10v18H7zM11 18h2" },
  { type: "url", use: "A web link: portfolio, LinkedIn", icon: "M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1" },
  { type: "number", use: "A number, with limits if you like", icon: "M9 4 7 20M17 4l-2 16M4 9h16M3 15h16" },
  { type: "date", use: "A date, from a calendar", icon: "M4 6h16v14H4zM4 10h16M8 3v4M16 3v4" },
  { type: "select", use: "Pick one, shown as buttons", icon: "M12 12m-8 0a8 8 0 1 0 16 0a8 8 0 1 0-16 0M12 12m-3 0a3 3 0 1 0 6 0a3 3 0 1 0-6 0" },
  { type: "dropdown", use: "Pick one from a longer list", icon: "M4 6h16v12H4zM14 11l2 2 2-2" },
  { type: "multiselect", use: "Pick any number of options", icon: "M4 5h6v6H4zM14 6h6M4 14h6v6H4zM14 16h6M5.5 8l1.5 1.5L9.5 6" },
  { type: "yesno", use: "A simple yes or no", icon: "M5 12l4 4 10-10" },
  { type: "consent", use: "One tick box, e.g. “I can work weekends”", icon: "M5 5h14v14H5zM8.5 12l2.5 2.5 4.5-5" },
  { type: "rating", use: "A scale, like 1 to 5 or 0 to 10", icon: "M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1L3.2 9.5l6.1-.9z" },
  { type: "file", use: "CVs, portfolios, work samples", icon: "M12 16V4M7 9l5-5 5 5M4 16v3a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-3" },
  { type: "section", use: "A heading and text to split the form", icon: "M5 5h14M5 10h14M5 15h8" },
];

export const ICONS = Object.fromEntries(PALETTE.map((p) => [p.type, p.icon])) as Record<FieldType, string>;

/** A new field of a type, ready to edit. */
export function starter(type: FieldType): { options: string[]; config: FieldConfig; label: string } {
  switch (type) {
    case "select":
    case "dropdown":
    case "multiselect":
      return { label: "", options: ["Option 1", "Option 2"], config: {} };
    case "file":
      return { label: "", options: [], config: { types: ["pdf", "word"], maxMb: MAX_FILE_MB, maxFiles: 1 } };
    case "rating":
      return { label: "", options: [], config: { min: 1, max: 5 } };
    default:
      return { label: "", options: [], config: {} };
  }
}

export const typeLabel = (t: FieldType) => FIELD_TYPE_LABELS[t];

/** Types the placeholder setting applies to. */
export const HAS_PLACEHOLDER: readonly FieldType[] = ["text", "textarea", "email", "phone", "url", "number", "dropdown"];
/** Types that can sit half-width next to another question. */
export const CAN_BE_HALF: readonly FieldType[] = ["text", "email", "phone", "url", "number", "date", "dropdown", "select", "multiselect", "yesno", "consent", "rating"];

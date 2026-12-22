import { z } from "zod";
import type { AnswerSnapshot, FieldConfig, FieldType, ShowIf } from "@/lib/db/schema";
import { t } from "@/modules/site/strings";

/**
 * Dynamic application forms: the question definitions an admin builds, and the Zod schema
 * the server builds from them to check an application. Client-safe (no server imports).
 *
 * Every application form asks for the applicant's name and email first and ends with the
 * privacy consent. Those three are fixed; the builder adds the questions in between.
 */

export const FIELD_TYPE_LABELS: Record<FieldType, string> = {
  text: "Short text",
  textarea: "Long text",
  email: "Email",
  phone: "Phone",
  url: "Link",
  number: "Number",
  date: "Date",
  select: "One choice",
  dropdown: "Dropdown",
  multiselect: "Several choices",
  yesno: "Yes or no",
  consent: "Consent checkbox",
  rating: "Rating scale",
  file: "File upload",
  section: "Section heading",
  address: "Address",
  money: "Money",
  note: "Text block",
};

/** Types that show something but take no answer. */
export const NO_ANSWER: readonly FieldType[] = ["section", "note"];
export const takesAnswer = (t: FieldType) => !NO_ANSWER.includes(t);

/** How a choice question looks: radio or tick-box list, a row of buttons, or a dropdown. Older forms: buttons. */
export function choiceLook(f: { type: FieldType; config?: FieldConfig }): "list" | "buttons" | "dropdown" {
  if (f.type === "dropdown") return "dropdown";
  const look = f.config?.look;
  if (look === "list" || look === "buttons") return look;
  if (look === "dropdown" && f.type === "multiselect") return "dropdown";
  return "buttons";
}

// ---------------------------------------------------------------- money

/** Currencies a money question can offer (ISO 4217). */
export const CURRENCIES = ["BDT", "USD", "EUR", "GBP", "INR", "AUD", "CAD", "SGD", "AED", "MYR", "PKR", "NPR"] as const;
/** How often an amount is paid. */
export const MONEY_PERIODS = ["hour", "day", "week", "month", "year", "once"] as const;
export type MoneyPeriod = (typeof MONEY_PERIODS)[number];

export function moneyCurrencies(c: FieldConfig): string[] {
  const picked = (c.currencies ?? []).filter((x) => (CURRENCIES as readonly string[]).includes(x));
  return picked.length ? picked : ["BDT"];
}
export function moneyPeriods(c: FieldConfig): MoneyPeriod[] {
  const picked = MONEY_PERIODS.filter((x) => (c.periods ?? []).includes(x));
  return picked.length ? picked : ["month"];
}

/** The day an application is made, as YYYY-MM-DD (UTC). */
export const todayIso = (now = new Date()) => now.toISOString().slice(0, 10);
/** A date limit as YYYY-MM-DD ("today" resolved), or undefined. */
export function dateLimit(v: string | undefined, now = new Date()): string | undefined {
  if (!v) return undefined;
  if (v === "today") return todayIso(now);
  return /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : undefined;
}
const shiftDay = (iso: string, days: number) => new Date(Date.parse(`${iso}T00:00:00Z`) + days * 86400000).toISOString().slice(0, 10);

/** Address parts asked, in order. */
export const ADDRESS_PARTS = ["street", "city", "region", "postcode", "country"] as const;
export type AddressPart = (typeof ADDRESS_PARTS)[number];
export const addressParts = (c: FieldConfig): AddressPart[] => (c.parts === "city" ? ["city", "country"] : [...ADDRESS_PARTS]);
/** Parts a required address must have. */
export const requiredAddressParts = (c: FieldConfig): AddressPart[] => (c.parts === "city" ? ["city", "country"] : ["street", "city", "country"]);

const PERIOD_WORDS: Record<MoneyPeriod, string> = { hour: "per hour", day: "per day", week: "per week", month: "per month", year: "per year", once: "in total" };

/** An address or money answer in one line, for admin and CSV. */
export function compoundText(type: FieldType, v: Record<string, string | number>): string {
  if (type === "money") {
    const amount = typeof v.amount === "number" ? v.amount.toLocaleString("en") : String(v.amount ?? "");
    const period = PERIOD_WORDS[v.period as MoneyPeriod] ?? "";
    return [amount, v.currency, period].filter(Boolean).join(" ");
  }
  return ADDRESS_PARTS.map((k) => v[k])
    .filter((x) => x !== undefined && String(x).trim())
    .join(", ");
}

/** Types whose answers are picked from a list (they need choices). */
export const CHOICE_TYPES: readonly FieldType[] = ["select", "dropdown", "multiselect"];
export const isChoice = (t: FieldType) => CHOICE_TYPES.includes(t);
/** Questions another question can depend on ("show only when..."). */
export const CONDITION_SOURCES: readonly FieldType[] = ["select", "dropdown", "multiselect", "yesno", "consent"];
export const YES_NO = ["Yes", "No"] as const;

/** Default width: short single-line answers share a row; everything else takes the full row. */
export function fieldWidth(f: { type: FieldType; config?: FieldConfig }): "full" | "half" {
  if (["section", "note", "textarea", "file", "address"].includes(f.type)) return "full";
  if (choiceLook(f) === "list" && !f.config?.width) return "full";
  if (f.config?.width) return f.config.width;
  return ["text", "email", "phone", "url", "number", "date", "dropdown"].includes(f.type) ? "half" : "full";
}

/** One question, as stored in form_fields (without row ids and timestamps). */
export type FormFieldDef = {
  key: string;
  type: FieldType;
  label: string;
  help: string;
  required: boolean;
  options: string[];
  config: FieldConfig;
};

/** A finished direct upload, as the browser reports it. Verified on the server before use. */
export type UploadRef = {
  /** HMAC ticket from our signing endpoint, naming the public id it allowed. */
  ticket: string;
  publicId: string;
  version: number;
  /** Cloudinary's response signature (sha1 of public_id + version + our secret). */
  signature: string;
  resourceType: "image" | "raw";
  format: string;
  bytes: number;
  name: string;
};

export const MAX_FILE_MB = 10;
export const MAX_FILES = 10;
export const MAX_FIELDS = 50;

/** File types an upload question can accept. Extensions are what Cloudinary is told to allow. */
export const FILE_GROUPS = {
  pdf: { formats: ["pdf"], label: "PDF" },
  word: { formats: ["doc", "docx"], label: "Word" },
  images: { formats: ["jpg", "jpeg", "png", "webp"], label: "images" },
  slides: { formats: ["ppt", "pptx"], label: "PowerPoint" },
  sheets: { formats: ["xls", "xlsx", "csv"], label: "spreadsheets" },
  text: { formats: ["txt"], label: "text files" },
  zip: { formats: ["zip"], label: "ZIP" },
} as const;
export type FileGroup = keyof typeof FILE_GROUPS;
export const FILE_GROUP_KEYS = Object.keys(FILE_GROUPS) as FileGroup[];
/** Every extension an applicant upload may ever have. */
export const ALL_FILE_FORMATS: readonly string[] = [...new Set(FILE_GROUP_KEYS.flatMap((g) => FILE_GROUPS[g].formats))];

/** The older `accept` setting, as file groups. */
export const FILE_KINDS = {
  documents: { groups: ["pdf", "word"] },
  images: { groups: ["images"] },
  any: { groups: ["pdf", "word", "zip", "images"] },
} as const satisfies Record<string, { groups: readonly FileGroup[] }>;
export type FileKind = keyof typeof FILE_KINDS;

/** The file groups a question accepts (new `types`, else the older `accept`, else PDF and Word). */
export function fileGroups(config: FieldConfig): FileGroup[] {
  const picked = (config.types ?? []).filter((g): g is FileGroup => g in FILE_GROUPS);
  if (picked.length) return FILE_GROUP_KEYS.filter((g) => picked.includes(g));
  const kind = config.accept && config.accept in FILE_KINDS ? config.accept : "documents";
  return [...FILE_KINDS[kind].groups];
}

/** Extensions a question accepts, e.g. ["pdf", "doc", "docx"]. */
export function fileFormats(config: FieldConfig): string[] {
  return fileGroups(config).flatMap((g) => [...FILE_GROUPS[g].formats]);
}

/**
 * "PDF or Word", "PDF, Word or images". The words come from the site's Texts (`apply.filetype.*`,
 * Apply page) when `copy` is given; without it, the defaults.
 */
export function fileTypesLabel(
  config: FieldConfig,
  copy: Partial<Record<string, string>> | ((key: string, vars?: Record<string, string | number>) => string) = {},
): string {
  const tr = typeof copy === "function" ? copy : (key: string, vars?: Record<string, string | number>) => t(copy, key, vars);
  const labels = fileGroups(config).map((g) => tr(`apply.filetype.${g}`));
  return labels.length > 1 ? tr("apply.filetype.list", { list: labels.slice(0, -1).join(", "), last: labels.at(-1) ?? "" }) : (labels[0] ?? "");
}

/** The picker's `accept` attribute. */
export const fileAccept = (config: FieldConfig) => fileFormats(config).map((f) => `.${f}`).join(",");

export function fileMaxMb(config: FieldConfig): number {
  const mb = Number(config.maxMb ?? MAX_FILE_MB);
  return Number.isFinite(mb) && mb > 0 ? Math.min(MAX_FILE_MB, mb) : MAX_FILE_MB;
}

export function fileMaxCount(config: FieldConfig): number {
  const n = Math.floor(Number(config.maxFiles ?? 1));
  return Number.isFinite(n) && n >= 1 ? Math.min(MAX_FILES, n) : 1;
}

/** Rating scale ends (1 to 5 unless set). */
export function ratingRange(config: FieldConfig): { min: number; max: number } {
  const min = config.min === 0 ? 0 : 1;
  const max = Math.min(10, Math.max(min + 1, Math.floor(Number(config.max ?? 5)) || 5));
  return { min, max };
}

/**
 * Questions used when a role has no form of its own. Their wording is the site's Texts
 * (`apply.default.*`, Apply page) when `copy` is given; a role's own form keeps its own words.
 */
export function defaultFields(copy: Partial<Record<string, string>> = {}): FormFieldDef[] {
  return [
    {
      key: "cv",
      type: "file",
      label: t(copy, "apply.default.cv"),
      help: t(copy, "apply.default.cv_help"),
      required: true,
      options: [],
      config: { accept: "documents", maxMb: 10 },
    },
    {
      key: "portfolio",
      type: "url",
      label: t(copy, "apply.default.portfolio"),
      help: "",
      required: false,
      options: [],
      config: {},
    },
    {
      key: "note",
      type: "textarea",
      label: t(copy, "apply.default.note"),
      help: t(copy, "apply.default.note_help"),
      required: false,
      options: [],
      config: { maxLength: 4000 },
    },
  ];
}

/** The default questions in today's wording (admin screens, seeds, tests). */
export const DEFAULT_FIELDS: FormFieldDef[] = defaultFields();

/** FormData name of a question's answer. Fixed fields use their own names (name, email, consent). */
export const fieldName = (key: string) => `f_${key}`;

/** Lowercase dashed key from a label ("Years of experience" -> "years-of-experience"). */
export function keyFromLabel(label: string): string {
  return (
    label
      .toLowerCase()
      .normalize("NFKD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 40)
      .replace(/-+$/g, "") || "question"
  );
}

// ---------------------------------------------------------------- conditions

/** Does an answer (its picked values) meet a condition? */
export function conditionMet(c: ShowIf, values: string[]): boolean {
  switch (c.op) {
    case "is":
      return c.value !== undefined && values.includes(c.value);
    case "is_not":
      return c.value === undefined || !values.includes(c.value);
    case "answered":
      return values.length > 0;
    case "empty":
      return values.length === 0;
  }
}

/**
 * The questions an applicant sees, in order, given their answers so far. A question whose
 * condition points at a hidden or later question is hidden too.
 */
export function visibleFields(fields: FormFieldDef[], read: (key: string) => string[]): FormFieldDef[] {
  const shown = new Set<string>();
  const out: FormFieldDef[] = [];
  for (const f of fields) {
    const c = f.config?.showIf;
    if (c && !(shown.has(c.field) && conditionMet(c, read(c.field)))) continue;
    shown.add(f.key);
    out.push(f);
  }
  return out;
}

/** Picked values of a question in submitted form data (blank values dropped). */
export function rawValues(fd: FormData, key: string): string[] {
  return fd
    .getAll(fieldName(key))
    .map((v) => (typeof v === "string" ? v.trim() : ""))
    .filter(Boolean);
}

/** The questions to check and store for a submission: the visible ones, without headings and text blocks. */
export function askedFields(fields: FormFieldDef[], fd: FormData): FormFieldDef[] {
  return visibleFields(fields, (k) => rawValues(fd, k)).filter((f) => takesAnswer(f.type));
}

/** A condition in words, for the builder ("Show when “Gender” is Female"). */
export function describeCondition(c: ShowIf, source?: { label: string; type: FieldType }): string {
  const label = source ? `“${source.label || "Untitled"}”` : "a question that no longer exists";
  if (source?.type === "consent") return c.op === "empty" ? `${label} is not ticked` : `${label} is ticked`;
  if (c.op === "answered") return `${label} is answered`;
  if (c.op === "empty") return `${label} is left blank`;
  return `${label} ${c.op === "is" ? (source?.type === "multiselect" ? "includes" : "is") : source?.type === "multiselect" ? "doesn't include" : "is not"} ${c.value ?? ""}`;
}

// ---------------------------------------------------------------- applicant answers

/**
 * Wording for the applicant's error messages: the site's Texts (keys `apply.*`). Missing keys use
 * the built-in defaults, so callers without the CMS (tests, previews) get today's text.
 */
export type ApplyCopy = Partial<Record<string, string>>;

const msg = (copy: ApplyCopy, label: string) => {
  const m = (key: string, vars: Record<string, string | number> = {}) => t(copy, `apply.q.${key}`, { label, ...vars });
  return {
    m,
    required: m("required"),
    long: (n: number) => m("too_long", { n: n.toLocaleString("en") }),
  };
};

const uploadRef = z.object({
  ticket: z.string().min(10).max(400),
  publicId: z.string().min(1).max(300),
  version: z.coerce.number().int().positive(),
  signature: z.string().regex(/^[a-f0-9]{40}$/),
  resourceType: z.enum(["image", "raw"]),
  format: z.string().regex(/^[a-z0-9]{1,5}$/i).transform((s) => s.toLowerCase()),
  bytes: z.coerce.number().int().positive(),
  name: z.string().trim().max(200).default(""),
});

/** A blank optional answer becomes null. */
const blankToNull = (s: unknown) => (typeof s === "string" && s.trim() === "" ? null : s);

/** A plain string with the question's shortest and longest answer. */
function sized(f: FormFieldDef, fallback: number, cap: number, copy: ApplyCopy) {
  const c = f.config ?? {};
  const max = Math.min(c.maxLength ?? fallback, cap);
  let inner = z.string().max(max);
  if (c.minLength) inner = inner.min(Math.min(c.minLength, max), { error: msg(copy, f.label).m("too_short", { n: Math.min(c.minLength, max) }) });
  return textLike(f, max, inner, copy);
}

function textLike(f: FormFieldDef, max: number, inner: z.ZodType<string, string>, copy: ApplyCopy) {
  const m = msg(copy, f.label);
  const base = z.string().trim().max(max, { error: m.long(max) });
  if (f.required) return base.min(1, { error: m.required }).pipe(inner);
  return z.preprocess(blankToNull, inner.nullable().default(null));
}

/** Zod schema for one answer. */
export function answerSchema(f: FormFieldDef, opts: { uploads: boolean; copy?: ApplyCopy } = { uploads: true }): z.ZodType {
  const copy = opts.copy ?? {};
  const m = msg(copy, f.label);
  const c = f.config ?? {};
  switch (f.type) {
    case "text":
      return sized(f, 300, 1000, copy);
    case "textarea":
      return sized(f, 4000, 10000, copy);
    case "email":
      return textLike(f, 200, z.email({ error: m.m("email") }), copy);
    case "phone":
      return textLike(f, 30, z.string().regex(/^\+?[0-9][0-9 ()\-.]{5,24}$/, { error: m.m("phone") }), copy);
    case "url":
      return textLike(
        f,
        500,
        z.url({ protocol: /^https?$/, hostname: z.regexes.domain, error: m.m("url") }),
        copy,
      );
    case "date": {
      // "today" allows a day either side: the applicant's day may differ from the server's (UTC).
      const lo = dateLimit(c.minDate);
      const hi = dateLimit(c.maxDate);
      const loOk = lo && c.minDate === "today" ? shiftDay(lo, -1) : lo;
      const hiOk = hi && c.maxDate === "today" ? shiftDay(hi, 1) : hi;
      return textLike(
        f,
        10,
        z
          .string()
          .refine((s) => /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(`${s}T00:00:00Z`)), { error: m.m("date") })
          .refine((s) => !loOk || s >= loOk, { error: m.m("date_min", { date: lo ?? "" }) })
          .refine((s) => !hiOk || s <= hiOk, { error: m.m("date_max", { date: hi ?? "" }) }),
        copy,
      );
    }
    case "number": {
      let n = z.coerce.number<string>({ error: m.m("number") }).refine(Number.isFinite, { error: m.m("number") });
      if (c.min !== undefined) n = n.refine((v) => v >= c.min!, { error: m.m("min", { n: c.min }) });
      if (c.max !== undefined) n = n.refine((v) => v <= c.max!, { error: m.m("max", { n: c.max }) });
      const s = z.string().trim().max(30);
      return f.required ? s.min(1, { error: m.required }).pipe(n) : z.preprocess(blankToNull, n.nullable().default(null));
    }
    case "select":
    case "dropdown": {
      const choice = z.enum(f.options as [string, ...string[]], { error: m.m("select") });
      return f.required ? choice : z.preprocess(blankToNull, choice.nullable().default(null));
    }
    case "yesno": {
      const choice = z.enum(YES_NO, { error: m.m("select") });
      return f.required ? choice : z.preprocess(blankToNull, choice.nullable().default(null));
    }
    case "rating": {
      const { min, max } = ratingRange(c);
      const n = z.coerce
        .number<string>({ error: m.m("rating", { min, max }) })
        .int({ error: m.m("rating", { min, max }) })
        .min(min, { error: m.m("rating", { min, max }) })
        .max(max, { error: m.m("rating", { min, max }) });
      const s = z.string().trim().max(3);
      return f.required ? s.min(1, { error: m.required }).pipe(n) : z.preprocess(blankToNull, n.nullable().default(null));
    }
    case "multiselect": {
      const choice = z.enum(f.options as [string, ...string[]], { error: m.m("multiselect") });
      let arr = z.array(choice).max(f.options.length);
      if (c.maxChoices) arr = arr.max(c.maxChoices, { error: m.m("max_choices", { n: c.maxChoices }) });
      if (f.required) arr = arr.min(1, { error: m.required });
      const fewest = c.minChoices && c.minChoices > 1 ? c.minChoices : 0;
      return arr
        .transform((a) => [...new Set(a)])
        .refine((a) => !fewest || a.length === 0 || a.length >= fewest, { error: m.m("min_choices", { n: fewest }) });
    }
    case "consent":
      return f.required
        ? z.literal("on", { error: m.m("consent") }).transform(() => true)
        : z.union([z.literal("on"), z.literal(""), z.undefined()]).transform((v) => v === "on");
    case "file": {
      const maxBytes = fileMaxMb(c) * 1024 * 1024;
      const formats = fileFormats(c);
      const most = fileMaxCount(c);
      const one = uploadRef
        .refine((u) => u.bytes <= maxBytes, { error: m.m("file_big", { n: fileMaxMb(c) }) })
        .refine((u) => formats.includes(u.format), { error: m.m("file_type", { kinds: fileTypesLabel(c, opts.copy) }) });
      let arr = z.array(one).max(most, { error: most === 1 ? m.m("file_one") : m.m("file_many", { n: most }) });
      // Without upload keys (a preview with no Cloudinary secret) a required file can't be sent, so it is optional there.
      if (f.required && opts.uploads) arr = arr.min(1, { error: m.m("file_missing") });
      return arr;
    }
    case "address": {
      const parts = addressParts(c);
      const word = (p: AddressPart) => t(opts.copy ?? {}, `apply.address.word.${p}`);
      const shape = Object.fromEntries(parts.map((p) => [p, z.string().trim().max(p === "postcode" ? 20 : 120, { error: m.long(p === "postcode" ? 20 : 120) }).default("")]));
      return z
        .object(shape)
        .superRefine((v, ctx) => {
          // An optional address may be left blank; once started, it needs at least the city and country.
          const must: AddressPart[] = f.required ? requiredAddressParts(c) : parts.some((p) => v[p]) ? ["city", "country"] : [];
          const missing = must.filter((p) => !v[p]);
          if (missing.length) {
            const list = missing.map(word);
            const text =
              list.length > 1
                ? t(opts.copy ?? {}, "apply.address.missing_many", { list: list.slice(0, -1).join(", "), last: list.at(-1) ?? "" })
                : t(opts.copy ?? {}, "apply.address.missing_one", { part: list[0] });
            ctx.addIssue({ code: "custom", message: m.m("address", { parts: text }) });
          }
        })
        .transform((v) => {
          const out = Object.fromEntries(parts.filter((p) => v[p]).map((p) => [p, v[p]]));
          return Object.keys(out).length ? out : null;
        });
    }
    case "money": {
      const currencies = moneyCurrencies(c);
      const periods = moneyPeriods(c);
      let amount = z.coerce.number<string>({ error: m.m("money") }).refine((v) => Number.isFinite(v) && v >= 0, { error: m.m("money") });
      if (c.min !== undefined) amount = amount.refine((v) => v >= c.min!, { error: m.m("min", { n: c.min }) });
      if (c.max !== undefined) amount = amount.refine((v) => v <= c.max!, { error: m.m("max", { n: c.max }) });
      const s = z.string().trim().max(20).transform((x) => x.replace(/[,\s]/g, ""));
      return z
        .object({ amount: s, currency: z.string().trim().default(currencies[0]), period: z.string().trim().default(periods[0]) })
        .superRefine((v, ctx) => {
          if (!v.amount) {
            if (f.required) ctx.addIssue({ code: "custom", message: m.required });
            return;
          }
          const n = amount.safeParse(v.amount);
          if (!n.success) ctx.addIssue({ code: "custom", message: n.error.issues[0]?.message ?? m.m("money") });
          if (!currencies.includes(v.currency) || !(periods as string[]).includes(v.period)) ctx.addIssue({ code: "custom", message: m.m("money_choice") });
        })
        .transform((v) => (v.amount ? { amount: Number(v.amount), currency: v.currency, period: v.period } : null));
    }
    case "section":
    case "note":
      return z.any().transform(() => null);
  }
}

/** Questions that take an answer (headings and text blocks don't). */
export const answerable = (fields: FormFieldDef[]) => fields.filter((f) => takesAnswer(f.type));

/** Server-side schema for a whole application: fixed name, email and consent, plus the form's questions. */
export function buildApplicationSchema(fields: FormFieldDef[], opts: { uploads: boolean; copy?: ApplyCopy } = { uploads: true }) {
  const copy = opts.copy ?? {};
  const name = z
    .string()
    .trim()
    .min(1, { error: t(copy, "apply.err.name") })
    .max(120, { error: t(copy, "apply.err.name_long") });
  const email = z.email({ error: t(copy, "apply.err.email") }).max(200);
  const consent = z.literal("on", { error: t(copy, "apply.err.consent") });
  const shape: Record<string, z.ZodType> = {};
  for (const f of answerable(fields)) shape[fieldName(f.key)] = answerSchema(f, { uploads: opts.uploads, copy });
  return z.object({ name, email, consent, answers: z.object(shape) });
}

/** Reads the raw values for a form from FormData (repeated keys for multiselect, JSON for files). */
export function applicationInput(fields: FormFieldDef[], fd: FormData) {
  const s = (k: string) => String(fd.get(k) ?? "");
  const answers: Record<string, unknown> = {};
  for (const f of answerable(fields)) {
    const name = fieldName(f.key);
    if (f.type === "multiselect") answers[name] = fd.getAll(name).map(String);
    else if (f.type === "address") answers[name] = Object.fromEntries(addressParts(f.config ?? {}).map((p) => [p, s(`${name}.${p}`)]));
    else if (f.type === "money") answers[name] = { amount: s(`${name}.amount`), currency: s(`${name}.currency`) || undefined, period: s(`${name}.period`) || undefined };
    else if (f.type === "file") {
      const raw = s(name);
      try {
        const parsed = raw ? (JSON.parse(raw) as unknown) : [];
        answers[name] = Array.isArray(parsed) ? parsed : [parsed];
      } catch {
        answers[name] = "invalid";
      }
    } else answers[name] = fd.has(name) ? s(name) : f.type === "consent" ? undefined : "";
  }
  return { name: s("name"), email: s("email").trim(), consent: s("consent"), answers };
}

/** Zod errors keyed by FormData field names (answers.f_cv -> f_cv). */
export function applicationFieldErrors(error: z.ZodError): Record<string, string> {
  const out: Record<string, string> = {};
  for (const issue of error.issues) {
    const path = issue.path.map(String);
    const key = path[0] === "answers" ? (path[1] ?? "form") : (path[0] ?? "form");
    out[key] ??= issue.message;
  }
  return out;
}

/** The answers as stored: each with the question as it was asked. Files are named, never linked. */
export function snapshotAnswers(fields: FormFieldDef[], answers: Record<string, unknown>): AnswerSnapshot[] {
  return answerable(fields).map((f) => {
    const v = answers[fieldName(f.key)];
    let value: AnswerSnapshot["value"];
    if (f.type === "file") value = (v as UploadRef[] | undefined)?.map((u) => u.name || `${f.label}.${u.format}`) ?? [];
    else value = (v ?? null) as AnswerSnapshot["value"];
    return { key: f.key, label: f.label, type: f.type, value };
  });
}

// ---------------------------------------------------------------- builder (admin)

const options = z
  .array(z.string().trim().min(1).max(100, { error: "Keep each choice under 100 characters." }))
  .max(30, { error: "Use at most 30 choices." });

const shortText = (max: number, what: string) => z.string().trim().max(max, { error: `Keep ${what} under ${max} characters.` });

const config = z
  .object({
    min: z.number().finite().optional(),
    max: z.number().finite().optional(),
    maxLength: z.number().int().min(1).max(10000).optional(),
    minLength: z.number().int().min(1).max(10000).optional(),
    maxChoices: z.number().int().min(1).max(30).optional(),
    minChoices: z.number().int().min(1).max(30).optional(),
    look: z.enum(["list", "buttons", "dropdown"]).optional(),
    minDate: z.union([z.literal("today"), z.iso.date()]).optional(),
    maxDate: z.union([z.literal("today"), z.iso.date()]).optional(),
    parts: z.enum(["full", "city"]).optional(),
    currencies: z.array(z.enum(CURRENCIES)).min(1).max(CURRENCIES.length).optional(),
    periods: z.array(z.enum(MONEY_PERIODS)).min(1).max(MONEY_PERIODS.length).optional(),
    accept: z.enum(["documents", "images", "any"]).optional(),
    types: z.array(z.enum(FILE_GROUP_KEYS as [FileGroup, ...FileGroup[]])).max(FILE_GROUP_KEYS.length).optional(),
    maxMb: z.number().int().min(1).max(MAX_FILE_MB).optional(),
    maxFiles: z.number().int().min(1).max(MAX_FILES).optional(),
    placeholder: shortText(120, "placeholders").optional(),
    width: z.enum(["full", "half"]).optional(),
    lowLabel: shortText(40, "scale labels").optional(),
    highLabel: shortText(40, "scale labels").optional(),
    showIf: z
      .object({
        field: z.string().trim().min(1).max(40),
        op: z.enum(["is", "is_not", "answered", "empty"]),
        value: z.string().trim().max(100).optional(),
      })
      .strict()
      .optional(),
  })
  .strict()
  .default({});

const fieldInput = z.object({
  id: z.uuid().optional(),
  key: z.string().trim().max(40).default(""),
  type: z.enum(Object.keys(FIELD_TYPE_LABELS) as [FieldType, ...FieldType[]]),
  label: z.string().trim().max(200, { error: "Keep labels under 200 characters." }).default(""),
  help: z.string().trim().max(2000, { error: "Keep help text under 2,000 characters." }).default(""),
  required: z.boolean().default(false),
  options: options.default([]),
  config,
});

/** Keys the fixed fields use; a question can't take them. */
const RESERVED_KEYS = new Set(["name", "email", "consent"]);

/** Settings that apply to a type; everything else is dropped so stored configs stay tidy. */
const CONFIG_KEYS: Record<FieldType, (keyof FieldConfig)[]> = {
  text: ["minLength", "maxLength", "placeholder", "width"],
  textarea: ["minLength", "maxLength", "placeholder"],
  email: ["placeholder", "width"],
  phone: ["placeholder", "width"],
  url: ["placeholder", "width"],
  number: ["min", "max", "placeholder", "width"],
  date: ["minDate", "maxDate", "width"],
  select: ["look", "width"],
  dropdown: ["placeholder", "width"],
  multiselect: ["look", "minChoices", "maxChoices", "placeholder", "width"],
  yesno: ["width"],
  consent: ["width"],
  rating: ["min", "max", "lowLabel", "highLabel", "width"],
  file: ["accept", "types", "maxMb", "maxFiles"],
  section: [],
  address: ["parts"],
  money: ["min", "max", "currencies", "periods", "placeholder", "width"],
  note: [],
};

function tidyConfig(type: FieldType, c: FieldConfig): FieldConfig {
  const out: FieldConfig = {};
  for (const k of [...CONFIG_KEYS[type], "showIf" as const]) {
    const v = c[k];
    if (v === undefined || v === "" || (typeof v === "number" && Number.isNaN(v))) continue;
    (out as Record<string, unknown>)[k] = v;
  }
  if (type === "file" && out.types?.length) delete out.accept;
  if (type === "select" && out.look === "dropdown") delete out.look;
  return out;
}

/** The form editor's payload: checked, keys made and de-duplicated, choices and conditions tidied. */
export const formDefSchema = z
  .object({
    name: z.string().trim().min(1, { error: "Name the form." }).max(120),
    description: z.string().trim().max(400).default(""),
    fields: z.array(fieldInput).max(MAX_FIELDS, { error: `Use at most ${MAX_FIELDS} questions.` }),
  })
  .transform((v, ctx) => {
    const used = new Set<string>();
    /** Submitted key (or label) -> stored key, so conditions follow a renamed key. */
    const renamed = new Map<string, string>();
    const keys = v.fields.map((f) => {
      const submitted = keyFromLabel(f.key || f.label);
      let key = submitted;
      if (RESERVED_KEYS.has(key)) key = `${key}-2`;
      const base = key;
      for (let n = 2; used.has(key); n++) key = `${base.slice(0, 36)}-${n}`;
      used.add(key);
      if (!renamed.has(submitted)) renamed.set(submitted, key);
      return key;
    });
    const fields = v.fields.map((f, i) => {
      const key = keys[i];
      const opts = [...new Set(f.options)];
      const choice = isChoice(f.type);
      const issue = (path: string, message: string) => ctx.addIssue({ code: "custom", path: ["fields", i, path], message });
      if (!f.label && f.type !== "note") issue("label", "Give every question a label.");
      if (f.type === "note" && !f.help) issue("help", "Write the text for every text block.");
      if (choice && opts.length < 2) issue("options", `“${f.label}” needs at least two choices.`);
      const cfg = f.config;
      if ((f.type === "number" || f.type === "money") && cfg.min !== undefined && cfg.max !== undefined && cfg.min > cfg.max) {
        issue("config", `“${f.label}”: the minimum is above the maximum.`);
      }
      if ((f.type === "text" || f.type === "textarea") && cfg.minLength && cfg.maxLength && cfg.minLength > cfg.maxLength) {
        issue("config", `“${f.label}”: the shortest answer is longer than the longest.`);
      }
      if (f.type === "multiselect" && cfg.minChoices && (cfg.minChoices > opts.length || (cfg.maxChoices && cfg.minChoices > cfg.maxChoices))) {
        issue("config", `“${f.label}”: the fewest choices is more than it allows.`);
      }
      if (f.type === "date") {
        const lo = dateLimit(cfg.minDate);
        const hi = dateLimit(cfg.maxDate);
        if (lo && hi && lo > hi) issue("config", `“${f.label}”: the earliest date is after the latest.`);
      }
      if (f.type === "rating") {
        const min = f.config.min ?? 1;
        const max = f.config.max ?? 5;
        if (![0, 1].includes(min) || max < 2 || max > 10 || !Number.isInteger(max)) {
          ctx.addIssue({ code: "custom", path: ["fields", i, "config"], message: `“${f.label}”: a scale starts at 0 or 1 and ends between 2 and 10.` });
        }
      }
      const config = tidyConfig(f.type, f.config);
      if (config.showIf) {
        const target = renamed.get(keyFromLabel(config.showIf.field));
        const j = target ? keys.indexOf(target) : -1;
        const source = j >= 0 ? v.fields[j] : undefined;
        if (!source || j >= i) {
          ctx.addIssue({ code: "custom", path: ["fields", i, "config"], message: `“${f.label}” depends on a question that must come before it.` });
        } else if (!CONDITION_SOURCES.includes(source.type)) {
          ctx.addIssue({ code: "custom", path: ["fields", i, "config"], message: `“${f.label}” can only depend on a choice, yes or no, or checkbox question.` });
        } else {
          const needsValue = config.showIf.op === "is" || config.showIf.op === "is_not";
          const allowed = source.type === "yesno" ? [...YES_NO] : [...new Set(source.options)];
          if (source.type === "consent" && needsValue) {
            config.showIf = { field: target!, op: config.showIf.op === "is" ? "answered" : "empty" };
          } else if (needsValue && !allowed.includes(config.showIf.value ?? "")) {
            ctx.addIssue({ code: "custom", path: ["fields", i, "config"], message: `“${f.label}”: pick which answer to “${source.label}” shows it.` });
          } else {
            config.showIf = needsValue ? { field: target!, op: config.showIf.op, value: config.showIf.value } : { field: target!, op: config.showIf.op };
          }
        }
      }
      return {
        ...f,
        key,
        label: f.type === "note" ? f.label || "Text block" : f.label,
        required: takesAnswer(f.type) ? f.required : false,
        options: choice ? opts : [],
        config,
      };
    });
    return { ...v, fields };
  });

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
  select: "Single choice",
  dropdown: "Dropdown",
  multiselect: "Multiple choice",
  yesno: "Yes or no",
  consent: "Checkbox",
  rating: "Rating scale",
  file: "File upload",
  section: "Heading and text",
};

/** Types whose answers are picked from a list (they need choices). */
export const CHOICE_TYPES: readonly FieldType[] = ["select", "dropdown", "multiselect"];
export const isChoice = (t: FieldType) => CHOICE_TYPES.includes(t);
/** Questions another question can depend on ("show only when..."). */
export const CONDITION_SOURCES: readonly FieldType[] = ["select", "dropdown", "multiselect", "yesno", "consent"];
export const YES_NO = ["Yes", "No"] as const;

/** Default width: short single-line answers share a row; everything else takes the full row. */
export function fieldWidth(f: { type: FieldType; config?: FieldConfig }): "full" | "half" {
  if (f.type === "section" || f.type === "textarea" || f.type === "file") return "full";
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

/** "PDF or Word", "PDF, Word or images". */
export function fileTypesLabel(config: FieldConfig): string {
  const labels = fileGroups(config).map((g) => FILE_GROUPS[g].label);
  return labels.length > 1 ? `${labels.slice(0, -1).join(", ")} or ${labels.at(-1)}` : (labels[0] ?? "");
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

/** Questions used when a role has no form of its own. */
export const DEFAULT_FIELDS: FormFieldDef[] = [
  {
    key: "cv",
    type: "file",
    label: "CV",
    help: "Only the hiring team can open it.",
    required: true,
    options: [],
    config: { accept: "documents", maxMb: 10 },
  },
  {
    key: "portfolio",
    type: "url",
    label: "Portfolio, GitHub or LinkedIn",
    help: "",
    required: false,
    options: [],
    config: {},
  },
  {
    key: "note",
    type: "textarea",
    label: "Why this role?",
    help: "A few lines is plenty.",
    required: false,
    options: [],
    config: { maxLength: 4000 },
  },
];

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

/** The questions to check and store for a submission: the visible ones, without headings. */
export function askedFields(fields: FormFieldDef[], fd: FormData): FormFieldDef[] {
  return visibleFields(fields, (k) => rawValues(fd, k)).filter((f) => f.type !== "section");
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
      return textLike(f, Math.min(c.maxLength ?? 300, 1000), z.string().max(Math.min(c.maxLength ?? 300, 1000)), copy);
    case "textarea":
      return textLike(f, Math.min(c.maxLength ?? 4000, 10000), z.string().max(Math.min(c.maxLength ?? 4000, 10000)), copy);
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
    case "date":
      return textLike(
        f,
        10,
        z.string().refine((s) => /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(`${s}T00:00:00Z`)), {
          error: m.m("date"),
        }),
        copy,
      );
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
      return arr.transform((a) => [...new Set(a)]);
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
        .refine((u) => formats.includes(u.format), { error: m.m("file_type", { kinds: fileTypesLabel(c) }) });
      let arr = z.array(one).max(most, { error: most === 1 ? m.m("file_one") : m.m("file_many", { n: most }) });
      // Without upload keys (a preview with no Cloudinary secret) a required file can't be sent, so it is optional there.
      if (f.required && opts.uploads) arr = arr.min(1, { error: m.m("file_missing") });
      return arr;
    }
    case "section":
      return z.any().transform(() => null);
  }
}

/** Questions that take an answer (headings don't). */
export const answerable = (fields: FormFieldDef[]) => fields.filter((f) => f.type !== "section");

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
    maxChoices: z.number().int().min(1).max(30).optional(),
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
  label: z.string().trim().min(1, { error: "Give every question a label." }).max(200, { error: "Keep labels under 200 characters." }),
  help: z.string().trim().max(600, { error: "Keep help text under 600 characters." }).default(""),
  required: z.boolean().default(false),
  options: options.default([]),
  config,
});

/** Keys the fixed fields use; a question can't take them. */
const RESERVED_KEYS = new Set(["name", "email", "consent"]);

/** Settings that apply to a type; everything else is dropped so stored configs stay tidy. */
const CONFIG_KEYS: Record<FieldType, (keyof FieldConfig)[]> = {
  text: ["maxLength", "placeholder", "width"],
  textarea: ["maxLength", "placeholder"],
  email: ["placeholder", "width"],
  phone: ["placeholder", "width"],
  url: ["placeholder", "width"],
  number: ["min", "max", "placeholder", "width"],
  date: ["width"],
  select: ["width"],
  dropdown: ["placeholder", "width"],
  multiselect: ["maxChoices", "width"],
  yesno: ["width"],
  consent: ["width"],
  rating: ["min", "max", "lowLabel", "highLabel", "width"],
  file: ["accept", "types", "maxMb", "maxFiles"],
  section: [],
};

function tidyConfig(type: FieldType, c: FieldConfig): FieldConfig {
  const out: FieldConfig = {};
  for (const k of [...CONFIG_KEYS[type], "showIf" as const]) {
    const v = c[k];
    if (v === undefined || v === "" || (typeof v === "number" && Number.isNaN(v))) continue;
    (out as Record<string, unknown>)[k] = v;
  }
  if (type === "file" && out.types?.length) delete out.accept;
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
      if (choice && opts.length < 2) {
        ctx.addIssue({ code: "custom", path: ["fields", i, "options"], message: `“${f.label}” needs at least two choices.` });
      }
      if (f.type === "number" && f.config.min !== undefined && f.config.max !== undefined && f.config.min > f.config.max) {
        ctx.addIssue({ code: "custom", path: ["fields", i, "config"], message: `“${f.label}”: the minimum is above the maximum.` });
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
        required: f.type === "section" ? false : f.required,
        options: choice ? opts : [],
        config,
      };
    });
    return { ...v, fields };
  });

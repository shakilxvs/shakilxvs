import { z } from "zod";
import type { AnswerSnapshot, FieldConfig, FieldType } from "@/lib/db/schema";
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
  select: "Single choice",
  multiselect: "Multiple choice",
  number: "Number",
  date: "Date",
  file: "File upload",
  consent: "Checkbox (consent)",
};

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
export const MAX_FIELDS = 30;

/** File kinds per `accept` setting: extensions Cloudinary will take, and MIME types for the picker. */
export const FILE_KINDS = {
  documents: { formats: ["pdf", "doc", "docx"], mime: ".pdf,.doc,.docx,application/pdf", label: "PDF or Word" },
  images: { formats: ["jpg", "jpeg", "png", "webp"], mime: "image/jpeg,image/png,image/webp", label: "JPG, PNG or WebP" },
  any: { formats: ["pdf", "doc", "docx", "jpg", "jpeg", "png", "webp", "zip"], mime: ".pdf,.doc,.docx,.zip,image/jpeg,image/png,image/webp", label: "PDF, Word, ZIP or an image" },
} as const;
export type FileKind = keyof typeof FILE_KINDS;

export function fileKind(config: FieldConfig): FileKind {
  return config.accept && config.accept in FILE_KINDS ? config.accept : "documents";
}

export function fileMaxMb(config: FieldConfig): number {
  const mb = Number(config.maxMb ?? MAX_FILE_MB);
  return Number.isFinite(mb) && mb > 0 ? Math.min(MAX_FILE_MB, mb) : MAX_FILE_MB;
}

/** Questions used when a role has no form of its own. */
export const DEFAULT_FIELDS: FormFieldDef[] = [
  {
    key: "cv",
    type: "file",
    label: "CV",
    help: "PDF or Word, up to 10 MB. Only the hiring team can open it.",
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
    case "select": {
      const choice = z.enum(f.options as [string, ...string[]], { error: m.m("select") });
      return f.required ? choice : z.preprocess(blankToNull, choice.nullable().default(null));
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
      const formats = FILE_KINDS[fileKind(c)].formats as readonly string[];
      const one = uploadRef
        .refine((u) => u.bytes <= maxBytes, { error: m.m("file_big", { n: fileMaxMb(c) }) })
        .refine((u) => formats.includes(u.format), { error: m.m("file_type", { kinds: FILE_KINDS[fileKind(c)].label }) });
      let arr = z.array(one).max(1, { error: m.m("file_one") });
      // Without upload keys (a preview with no Cloudinary secret) a required file can't be sent, so it is optional there.
      if (f.required && opts.uploads) arr = arr.min(1, { error: m.m("file_missing") });
      return arr;
    }
  }
}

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
  for (const f of fields) shape[fieldName(f.key)] = answerSchema(f, { uploads: opts.uploads, copy });
  return z.object({ name, email, consent, answers: z.object(shape) });
}

/** Reads the raw values for a form from FormData (repeated keys for multiselect, JSON for files). */
export function applicationInput(fields: FormFieldDef[], fd: FormData) {
  const s = (k: string) => String(fd.get(k) ?? "");
  const answers: Record<string, unknown> = {};
  for (const f of fields) {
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
  return fields.map((f) => {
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

const config = z
  .object({
    min: z.number().finite().optional(),
    max: z.number().finite().optional(),
    maxLength: z.number().int().min(1).max(10000).optional(),
    maxChoices: z.number().int().min(1).max(30).optional(),
    accept: z.enum(["documents", "images", "any"]).optional(),
    maxMb: z.number().int().min(1).max(MAX_FILE_MB).optional(),
  })
  .strict()
  .default({});

const fieldInput = z.object({
  id: z.uuid().optional(),
  key: z.string().trim().max(40).default(""),
  type: z.enum(["text", "textarea", "email", "phone", "url", "select", "multiselect", "number", "date", "file", "consent"]),
  label: z.string().trim().min(1, { error: "Give every question a label." }).max(200, { error: "Keep labels under 200 characters." }),
  help: z.string().trim().max(300, { error: "Keep help text under 300 characters." }).default(""),
  required: z.boolean().default(false),
  options: options.default([]),
  config,
});

/** Keys the fixed fields use; a question can't take them. */
const RESERVED_KEYS = new Set(["name", "email", "consent"]);

/** The form editor's payload: checked, keys made and de-duplicated, choices tidied. */
export const formDefSchema = z
  .object({
    name: z.string().trim().min(1, { error: "Name the form." }).max(120),
    description: z.string().trim().max(400).default(""),
    fields: z.array(fieldInput).max(MAX_FIELDS, { error: `Use at most ${MAX_FIELDS} questions.` }),
  })
  .transform((v, ctx) => {
    const used = new Set<string>();
    const fields = v.fields.map((f, i) => {
      let key = keyFromLabel(f.key || f.label);
      if (RESERVED_KEYS.has(key)) key = `${key}-2`;
      const base = key;
      for (let n = 2; used.has(key); n++) key = `${base.slice(0, 36)}-${n}`;
      used.add(key);
      const opts = [...new Set(f.options)];
      const choice = f.type === "select" || f.type === "multiselect";
      if (choice && opts.length < 2) {
        ctx.addIssue({ code: "custom", path: ["fields", i, "options"], message: `“${f.label}” needs at least two choices.` });
      }
      if (f.type === "number" && f.config.min !== undefined && f.config.max !== undefined && f.config.min > f.config.max) {
        ctx.addIssue({ code: "custom", path: ["fields", i, "config"], message: `“${f.label}”: the minimum is above the maximum.` });
      }
      return { ...f, key, options: choice ? opts : [] };
    });
    return { ...v, fields };
  });


import "server-only";
import { createHash } from "node:crypto";
import type { Db } from "@/lib/db";
import { upsertContact } from "@/modules/contacts/store";
import { applicationEvents, applicationFiles, applications, type AnswerSnapshot } from "@/lib/db/schema";
import { fetchAsset } from "@/modules/media/admin-api";
import { t } from "@/modules/site/strings";
import { fieldName, fileFormats, fileMaxMb, fileTypesLabel, type ApplyCopy, type FormFieldDef, type UploadRef } from "./form-schema";
import { verifyApplicantUpload, type CloudinaryKeys } from "./uploads";

/** Applicant-facing reference, e.g. AP-1A2B3C4D. */
export const newApplicationRef = () => `AP-${crypto.randomUUID().replace(/-/g, "").slice(0, 8).toUpperCase()}`;

/** Key for the per-email limit (the address itself never reaches the rate-limit table). */
export const emailLimitKey = (email: string, secret: string) =>
  `form:apply-email:${createHash("sha256").update(`${secret}:${email.trim().toLowerCase()}`).digest("hex").slice(0, 32)}`;

/** The uploads in parsed answers, with the field each belongs to. */
export function uploadsIn(fields: FormFieldDef[], answers: Record<string, unknown>) {
  return fields
    .filter((f) => f.type === "file")
    .flatMap((f) => ((answers[fieldName(f.key)] as UploadRef[] | undefined) ?? []).map((u) => ({ field: f, upload: u })));
}

/** Every upload must carry our ticket and Cloudinary's signature. Returns the field key of the first bad one. */
export function checkUploads(
  fields: FormFieldDef[],
  answers: Record<string, unknown>,
  keys: Pick<CloudinaryKeys, "apiSecret"> | null,
  ticketSecret: string,
): { ok: true } | { ok: false; field: string } {
  for (const { field, upload } of uploadsIn(fields, answers)) {
    if (!keys) return { ok: false, field: fieldName(field.key) };
    if (!verifyApplicantUpload(upload, fileFormats(field.config), keys, ticketSecret).ok) return { ok: false, field: fieldName(field.key) };
  }
  return { ok: true };
}

/**
 * The browser reports each file's size and format; Cloudinary's signature doesn't cover them.
 * So before anything is stored, read every upload back from Cloudinary (Admin API) and check
 * the real size, format and private delivery type, then keep those real values.
 */
export async function confirmStoredUploads(
  fields: FormFieldDef[],
  answers: Record<string, unknown>,
  keys: CloudinaryKeys,
  fetchImpl: typeof fetch = fetch,
  copy: ApplyCopy = {},
): Promise<{ ok: true } | { ok: false; field: string; message: string }> {
  for (const { field, upload } of uploadsIn(fields, answers)) {
    const name = fieldName(field.key);
    let real: Awaited<ReturnType<typeof fetchAsset>>;
    try {
      real = await fetchAsset({ cloud: keys.cloud, apiKey: keys.apiKey, apiSecret: keys.apiSecret, folder: keys.folder }, upload.resourceType, upload.publicId, fetchImpl);
    } catch {
      return { ok: false, field: name, message: t(copy, "apply.err.file_unchecked") };
    }
    if (!real || real.type !== "authenticated") return { ok: false, field: name, message: t(copy, "apply.err.upload_again") };
    if (real.bytes > fileMaxMb(field.config) * 1024 * 1024) return { ok: false, field: name, message: t(copy, "apply.q.file_big", { label: field.label, n: fileMaxMb(field.config) }) };
    const format = (real.format ?? upload.format).toLowerCase();
    if (!fileFormats(field.config).includes(format)) {
      return { ok: false, field: name, message: t(copy, "apply.q.file_type", { label: field.label, kinds: fileTypesLabel(field.config, copy) }) };
    }
    upload.bytes = real.bytes;
    upload.format = format;
  }
  return { ok: true };
}

export type NewApplication = {
  jobId: string | null;
  jobTitle: string;
  formId: string | null;
  name: string;
  email: string;
  answers: AnswerSnapshot[];
  files: { fieldKey: string; upload: UploadRef }[];
};

/** A stored upload, for linking it (through admin) from the alert email. */
export type StoredFile = { id: string; fieldKey: string; name: string };

/** Stores an application with its files and the first timeline event, in one transaction. */
export async function storeApplication(db: Db, a: NewApplication): Promise<{ id: string; ref: string; files: StoredFile[] }> {
  const ref = newApplicationRef();
  const saved = await db.transaction(async (tx) => {
    const [row] = await tx
      .insert(applications)
      .values({
        ref,
        jobId: a.jobId,
        jobTitle: a.jobTitle,
        formId: a.formId,
        name: a.name,
        email: a.email.trim().toLowerCase(),
        answers: a.answers,
        consentAt: new Date(),
      })
      .returning({ id: applications.id });
    let files: StoredFile[] = [];
    if (a.files.length) {
      files = await tx
        .insert(applicationFiles)
        .values(
          a.files.map(({ fieldKey, upload }) => ({
            applicationId: row.id,
            fieldKey,
            publicId: upload.publicId,
            resourceType: upload.resourceType,
            format: upload.format,
            bytes: upload.bytes,
            originalName: upload.name.slice(0, 200),
          })),
        )
        .returning({ id: applicationFiles.id, fieldKey: applicationFiles.fieldKey, name: applicationFiles.originalName });
    }
    await tx.insert(applicationEvents).values({ applicationId: row.id, type: "applied", toStage: "applied", data: { via: a.jobId ? "role" : "general" } });
    return { id: row.id, ref, files };
  });
  // Contacts: after the commit, so a failed contact write can never undo the application.
  await upsertContact(db, { email: a.email, name: a.name, type: "applicant", source: "application" });
  return saved;
}

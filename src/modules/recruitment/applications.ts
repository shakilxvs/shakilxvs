import "server-only";
import { createHash } from "node:crypto";
import type { Db } from "@/lib/db";
import { applicationEvents, applicationFiles, applications, type AnswerSnapshot } from "@/lib/db/schema";
import { fieldName, fileKind, type FormFieldDef, type UploadRef } from "./form-schema";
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
    if (!verifyApplicantUpload(upload, fileKind(field.config), keys, ticketSecret).ok) return { ok: false, field: fieldName(field.key) };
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

/** Stores an application with its files and the first timeline event, in one transaction. */
export async function storeApplication(db: Db, a: NewApplication): Promise<{ id: string; ref: string }> {
  const ref = newApplicationRef();
  return db.transaction(async (tx) => {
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
    if (a.files.length) {
      await tx.insert(applicationFiles).values(
        a.files.map(({ fieldKey, upload }) => ({
          applicationId: row.id,
          fieldKey,
          publicId: upload.publicId,
          resourceType: upload.resourceType,
          format: upload.format,
          bytes: upload.bytes,
          originalName: upload.name.slice(0, 200),
        })),
      );
    }
    await tx.insert(applicationEvents).values({ applicationId: row.id, type: "applied", toStage: "applied", data: { via: a.jobId ? "role" : "general" } });
    return { id: row.id, ref };
  });
}

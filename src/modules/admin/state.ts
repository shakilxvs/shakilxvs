import type { z } from "zod";

/** Result of an admin form action, read by the client form kit. */
export type ActionState =
  | { status: "idle" }
  | { status: "ok"; message: string; id?: string; redirectTo?: string }
  | { status: "error"; message: string; fieldErrors?: Record<string, string> };

export const IDLE: ActionState = { status: "idle" };

export function fail(message: string, fieldErrors?: Record<string, string>): ActionState {
  return { status: "error", message, fieldErrors };
}

export function ok(message: string, extra: { id?: string; redirectTo?: string } = {}): ActionState {
  return { status: "ok", message, ...extra };
}

/** First error per field, keyed by the top-level field name. */
export function zodFail(error: z.ZodError, message = "Some fields need a look."): ActionState {
  const fieldErrors: Record<string, string> = {};
  for (const issue of error.issues) {
    const key = String(issue.path[0] ?? "form");
    fieldErrors[key] ??= issue.message;
  }
  return fail(message, fieldErrors);
}

/** Postgres unique violation (23505), from any driver. */
export function isUniqueViolation(err: unknown): boolean {
  const e = err as { code?: string; cause?: { code?: string } };
  return e?.code === "23505" || e?.cause?.code === "23505";
}

import type { ApplicationStage } from "@/lib/db/schema";

/**
 * Application pipeline rules (pure, client-safe):
 * Applied → Initial screening → Shortlisted → Interview → Technical assessment → Final review →
 * Offer sent → Hired (the directive's names; the stored values stay short),
 * with rejected and withdrawn reachable from any open stage.
 */

/** Open stages in pipeline order (an application here can still move). */
export const OPEN_STAGES = ["applied", "screening", "shortlisted", "interview", "assessment", "final", "offer"] as const;
/** Board columns: the open stages plus hired. */
export const BOARD_STAGES = [...OPEN_STAGES, "hired"] as const;
export const CLOSED_STAGES = ["rejected", "withdrawn"] as const;

export const STAGE_LABELS: Record<ApplicationStage, string> = {
  applied: "Applied",
  screening: "Initial screening",
  shortlisted: "Shortlisted",
  interview: "Interview",
  assessment: "Technical assessment",
  final: "Final review",
  offer: "Offer sent",
  hired: "Hired",
  rejected: "Rejected",
  withdrawn: "Withdrawn",
};

export const isClosed = (s: ApplicationStage) => (CLOSED_STAGES as readonly string[]).includes(s);

export type TransitionCheck = { ok: true } | { ok: false; reason: string };

/**
 * May an application move from `from` to `to`?
 * - Between open stages: any direction (owners skip and go back).
 * - Hired only from offer. Hired is final (the invite carries on from there).
 * - Rejected or withdrawn from any open stage, and back (restore) to the stage it left.
 */
export function canMove(from: ApplicationStage, to: ApplicationStage, previous?: ApplicationStage | null): TransitionCheck {
  if (from === to) return { ok: false, reason: `It is already in ${STAGE_LABELS[to]}.` };
  if (from === "hired") return { ok: false, reason: "Hired is final." };
  if (isClosed(from)) {
    if (isClosed(to)) return { ok: true };
    if (previous && to === previous) return { ok: true };
    if (!previous && to === "applied") return { ok: true };
    return { ok: false, reason: `Restore it to ${STAGE_LABELS[previous ?? "applied"]} first.` };
  }
  if (to === "hired") return from === "offer" ? { ok: true } : { ok: false, reason: "Make an offer before hiring." };
  return { ok: true };
}

/** Next and previous open stage, for the quick buttons. */
export function nextStage(s: ApplicationStage): ApplicationStage | null {
  if (s === "offer") return "hired";
  const i = OPEN_STAGES.indexOf(s as (typeof OPEN_STAGES)[number]);
  return i >= 0 && i < OPEN_STAGES.length - 1 ? OPEN_STAGES[i + 1] : null;
}

export function previousStage(s: ApplicationStage): ApplicationStage | null {
  const i = OPEN_STAGES.indexOf(s as (typeof OPEN_STAGES)[number]);
  return i > 0 ? OPEN_STAGES[i - 1] : null;
}

/**
 * The status email (application-status template) a move can send, if any. Interview and offer
 * have their own emails with details, sent from their forms.
 */
export function statusEmailFor(to: ApplicationStage): "reviewing" | "shortlisted" | "rejected" | null {
  if (to === "screening") return "reviewing";
  if (to === "shortlisted") return "shortlisted";
  if (to === "rejected") return "rejected";
  return null;
}

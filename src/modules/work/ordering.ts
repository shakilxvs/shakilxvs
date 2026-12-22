import type { TaskPriority, TaskStatus } from "./schema";

/** Ported from XVSTask `src/taskOrdering.js` and `src/businessOrdering.js` (same rules, same tests). */

export type SortableTask = {
  status: TaskStatus;
  priority: TaskPriority;
  deadline: string | null;
  title: string;
  createdAt: string;
  updatedAt: string;
};

export const SORT_MODES = ["deadline", "newest", "oldest", "updated", "deadline_latest", "priority_high", "priority_low", "title_az", "title_za"] as const;
export type SortMode = (typeof SORT_MODES)[number];

export const SORT_LABELS: Record<SortMode, string> = {
  deadline: "Smart order",
  newest: "Newest",
  oldest: "Oldest",
  updated: "Recently updated",
  deadline_latest: "Latest deadline",
  priority_high: "Priority: high first",
  priority_low: "Priority: low first",
  title_az: "Title A–Z",
  title_za: "Title Z–A",
};

const PRIORITY_ORDER: Record<string, number> = { urgent: 0, high: 1, normal: 2, low: 3 };
const rank = (t: SortableTask) => PRIORITY_ORDER[t.priority] ?? PRIORITY_ORDER.normal;
const cmp = (a: string | null | undefined, b: string | null | undefined) => String(a ?? "").localeCompare(String(b ?? ""));

function deadlineDays(t: SortableTask, today: string): number | null {
  if (!t.deadline || !today) return null;
  const d = Date.parse(`${t.deadline}T00:00:00Z`);
  const n = Date.parse(`${today}T00:00:00Z`);
  if (!Number.isFinite(d) || !Number.isFinite(n)) return null;
  return Math.round((d - n) / 86_400_000);
}

function bucket(t: SortableTask, today: string): number {
  if (t.status === "done") return 5;
  const days = deadlineDays(t, today);
  if (days !== null && days < 0) return 0;
  if (days === 0) return 1;
  if (days !== null && days > 0 && t.priority !== "low") return 2;
  if (days !== null) return 3;
  return 4;
}

function manual(a: SortableTask, b: SortableTask, mode: SortMode): number {
  switch (mode) {
    case "newest":
      return cmp(b.createdAt, a.createdAt);
    case "oldest":
      return cmp(a.createdAt, b.createdAt);
    case "updated":
      return cmp(b.updatedAt, a.updatedAt);
    case "deadline_latest":
      return cmp(b.deadline, a.deadline);
    case "priority_high":
      return rank(a) - rank(b);
    case "priority_low":
      return rank(b) - rank(a);
    case "title_az":
      return cmp(a.title, b.title);
    case "title_za":
      return cmp(b.title, a.title);
    default:
      return 0;
  }
}

/**
 * Default order: overdue open tasks (most recently overdue first), due today by priority,
 * future non-low by priority then date, other dated tasks by date, undated, then done.
 * A chosen sort mode replaces the automatic order. The input is never mutated.
 */
export function smartSortTasks<T extends SortableTask>(tasks: readonly T[], today: string, mode: SortMode = "deadline"): T[] {
  const indexed = tasks.map((task, index) => ({ task, index }));
  if (mode !== "deadline") {
    return indexed.sort((l, r) => manual(l.task, r.task, mode) || l.index - r.index).map((i) => i.task);
  }
  return indexed
    .map((i) => ({ ...i, bucket: bucket(i.task, today) }))
    .sort((l, r) => {
      if (l.bucket !== r.bucket) return l.bucket - r.bucket;
      const a = l.task;
      const b = r.task;
      if (l.bucket === 0) return cmp(b.deadline, a.deadline) || rank(a) - rank(b) || l.index - r.index;
      if (l.bucket === 1) return rank(a) - rank(b) || l.index - r.index;
      if (l.bucket === 2) return rank(a) - rank(b) || cmp(a.deadline, b.deadline) || l.index - r.index;
      if (l.bucket === 3) return cmp(a.deadline, b.deadline) || l.index - r.index;
      return cmp(b.updatedAt, a.updatedAt) || l.index - r.index;
    })
    .map((i) => i.task);
}

/** Move one business before another (owner drag-reorder), without mutating the input. */
export function moveInOrder<T extends { id: string }>(items: readonly T[], sourceId: string, targetId: string): T[] {
  if (!sourceId || !targetId || sourceId === targetId) return [...items];
  const from = items.findIndex((i) => i.id === sourceId);
  const to = items.findIndex((i) => i.id === targetId);
  if (from < 0 || to < 0) return [...items];
  const next = [...items];
  const [moved] = next.splice(from, 1);
  next.splice(from < to ? to - 1 : to, 0, moved);
  return next;
}

/** Move an item one step up or down (keyboard-friendly reorder). */
export function nudge<T extends { id: string }>(items: readonly T[], id: string, dir: -1 | 1): T[] {
  const i = items.findIndex((x) => x.id === id);
  const j = i + dir;
  if (i < 0 || j < 0 || j >= items.length) return [...items];
  const next = [...items];
  [next[i], next[j]] = [next[j], next[i]];
  return next;
}

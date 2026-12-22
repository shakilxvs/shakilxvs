import { addDays } from "./dates";
import type { TaskPriority, TaskStatus } from "./schema";

/**
 * Overview filters and the deadline calendar, ported from XVSTask `src/overviewDateFilter.js`
 * and `src/taskCalendar.js` (same behaviour, typed).
 */

export type ViewTask = {
  id: string;
  businessId: string;
  categoryId: string | null;
  status: TaskStatus;
  priority: TaskPriority;
  deadline: string | null;
  createdDate: string;
};

const isOpen = (t: ViewTask) => t.status !== "done";
export const isOverdue = (t: ViewTask, today: string) => isOpen(t) && !!t.deadline && t.deadline.slice(0, 10) < today;
const isDueSoon = (t: ViewTask, today: string) => {
  const d = (t.deadline ?? "").slice(0, 10);
  return isOpen(t) && !!d && d >= today && d <= addDays(today, 2);
};
export const isUrgent = (t: ViewTask, today: string) => isOpen(t) && (t.priority === "urgent" || isDueSoon(t, today));

// ------------------------------------------------------------------ overview

export const RANGES = ["all", "today", "7", "30", "month", "custom"] as const;
export type Range = (typeof RANGES)[number];
export const RANGE_LABELS: Record<Range, string> = { all: "All time", today: "Today", "7": "Next 7 days", "30": "Next 30 days", month: "This month", custom: "Custom" };

export type RangeOptions = { range: Range; today: string; customFrom?: string; customTo?: string };

/** Inclusive bounds for the date selector. */
export function rangeBounds({ range, today, customFrom = "", customTo = "" }: RangeOptions): [string, string] {
  if (range === "today") return [today, today];
  if (range === "7") return [today, addDays(today, 7)];
  if (range === "30") return [today, addDays(today, 30)];
  if (range === "month") {
    const [y, m] = today.slice(0, 7).split("-").map(Number);
    return [`${today.slice(0, 7)}-01`, new Date(Date.UTC(y, m, 0)).toISOString().slice(0, 10)];
  }
  if (range === "custom") return [customFrom, customTo];
  return ["", ""];
}

/** The date range applies to every status, by deadline (or created date when undated). */
export function filterByRange<T extends ViewTask>(tasks: readonly T[], opts: RangeOptions): T[] {
  if (opts.range === "all") return [...tasks];
  const [from, to] = rangeBounds(opts);
  if (!from || !to || from > to) return [];
  return tasks.filter((t) => {
    const anchor = (t.deadline || t.createdDate || "").slice(0, 10);
    return !!anchor && anchor >= from && anchor <= to;
  });
}

export const QUICK_FILTERS = ["all", "open", "in_progress", "delayed", "completed", "urgent"] as const;
export type QuickFilter = (typeof QUICK_FILTERS)[number];
export const QUICK_LABELS: Record<QuickFilter, string> = {
  all: "All",
  open: "To do",
  in_progress: "In progress",
  delayed: "Delayed",
  completed: "Done",
  urgent: "Urgent",
};

export function applyQuickFilter<T extends ViewTask>(tasks: readonly T[], filter: QuickFilter, priority: TaskPriority | "all", today: string): T[] {
  let r = [...tasks];
  if (filter === "open") r = r.filter((t) => t.status === "todo");
  if (filter === "in_progress") r = r.filter((t) => t.status === "in_progress");
  if (filter === "delayed") r = r.filter((t) => isOverdue(t, today));
  if (filter === "completed") r = r.filter((t) => t.status === "done");
  if (filter === "urgent") r = r.filter((t) => isUrgent(t, today));
  if (priority !== "all") r = r.filter((t) => t.priority === priority);
  return r;
}

export type Metrics = { total: number; open: number; inProgress: number; completed: number; urgent: number; delayed: number; progress: number };

/** Summary counts use the date-scoped set and stay stable while a status filter is on. */
export function overviewMetrics(tasks: readonly ViewTask[], today: string): Metrics {
  const completed = tasks.filter((t) => t.status === "done").length;
  const active = tasks.filter(isOpen);
  return {
    total: tasks.length,
    open: tasks.filter((t) => t.status === "todo").length,
    inProgress: tasks.filter((t) => t.status === "in_progress").length,
    completed,
    urgent: active.filter((t) => isUrgent(t, today)).length,
    delayed: active.filter((t) => isOverdue(t, today)).length,
    progress: tasks.length ? Math.round((completed / tasks.length) * 100) : 0,
  };
}

// ------------------------------------------------------------------ calendar

/** Sunday-first grid covering the month: 5 or 6 weeks (a six-week grid when the month needs it). */
export function calendarGrid(monthStart: string): string[] {
  if (!/^\d{4}-\d{2}(-\d{2})?$/.test(monthStart)) throw new Error("Calendar month must be YYYY-MM or YYYY-MM-DD.");
  const first = new Date(`${monthStart.slice(0, 7)}-01T00:00:00.000Z`);
  const offset = first.getUTCDay();
  const [y, m] = monthStart.slice(0, 7).split("-").map(Number);
  const days = new Date(Date.UTC(y, m, 0)).getUTCDate();
  const cells = Math.ceil((offset + days) / 7) * 7;
  const start = new Date(first);
  start.setUTCDate(start.getUTCDate() - offset);
  return Array.from({ length: cells }, (_, i) => {
    const d = new Date(start);
    d.setUTCDate(start.getUTCDate() + i);
    return d.toISOString().slice(0, 10);
  });
}

export type CalendarFilters = { businessId?: string; categoryIds?: string[]; status?: string; priority?: string };

export function filterCalendarTasks<T extends ViewTask>(
  tasks: readonly T[],
  businesses: ReadonlyArray<{ id: string; archivedAt: Date | string | null }>,
  f: CalendarFilters,
  today: string,
): T[] {
  const allowed = new Set(businesses.filter((b) => !b.archivedAt).map((b) => b.id));
  return tasks.filter((t) => {
    const d = (t.deadline ?? "").slice(0, 10);
    if (!d || !allowed.has(t.businessId)) return false;
    if (f.businessId && t.businessId !== f.businessId) return false;
    if (f.categoryIds?.length && !f.categoryIds.includes(t.categoryId ?? "")) return false;
    const overdue = t.status !== "done" && d < today;
    if (f.status === "open" && t.status === "done") return false;
    if (f.status === "todo" && t.status !== "todo") return false;
    if (f.status === "in_progress" && t.status !== "in_progress") return false;
    if (f.status === "done" && t.status !== "done") return false;
    if (f.status === "overdue" && !overdue) return false;
    if (f.priority && t.priority !== f.priority) return false;
    return true;
  });
}

export type DayCounts = { total: number; todo: number; inProgress: number; done: number; delayed: number };

/** Per-day status breakdown. Delayed (derived) wins over To do / In progress. */
export function dayStatusCounts(tasks: readonly ViewTask[], today: string): Record<string, DayCounts> {
  const out: Record<string, DayCounts> = {};
  for (const t of tasks) {
    const d = (t.deadline ?? "").slice(0, 10);
    if (!d) continue;
    const day = (out[d] ??= { total: 0, todo: 0, inProgress: 0, done: 0, delayed: 0 });
    day.total += 1;
    if (t.status === "done") day.done += 1;
    else if (today && d < today) day.delayed += 1;
    else if (t.status === "in_progress") day.inProgress += 1;
    else day.todo += 1;
  }
  return out;
}

export function monthSummary(tasks: readonly ViewTask[], monthStart: string) {
  const key = monthStart.slice(0, 7);
  const inMonth = tasks.filter((t) => (t.deadline ?? "").slice(0, 7) === key);
  const counts: Record<string, number> = {};
  for (const t of inMonth) counts[t.deadline!.slice(0, 10)] = (counts[t.deadline!.slice(0, 10)] ?? 0) + 1;
  const busy = Object.keys(counts);
  const [y, m] = key.split("-").map(Number);
  const daysInMonth = new Date(Date.UTC(y, m, 0)).getUTCDate();
  const busiest = [...busy].sort((a, b) => counts[b] - counts[a] || a.localeCompare(b))[0] ?? null;
  return {
    taskCount: inMonth.length,
    busyDays: busy.length,
    freeDays: Math.max(0, daysInMonth - busy.length),
    busiestDate: busiest,
    busiestCount: busiest ? counts[busiest] : 0,
    daysInMonth,
  };
}

export function monthLabel(monthStart: string): string {
  return new Date(`${monthStart.slice(0, 7)}-01T00:00:00.000Z`).toLocaleDateString("en-US", { month: "long", year: "numeric", timeZone: "UTC" });
}

export function shiftMonth(month: string, delta: number): string {
  const [y, m] = month.split("-").map(Number);
  const d = new Date(Date.UTC(y, m - 1 + delta, 1));
  return d.toISOString().slice(0, 7);
}

/** Categories grouped by name across businesses (one calendar filter per name). */
export function calendarCategoryOptions(categories: ReadonlyArray<{ id: string; businessId: string; name: string }>, businessId = "") {
  const groups = new Map<string, { key: string; name: string; ids: string[]; businessIds: string[] }>();
  for (const c of categories) {
    if (businessId && c.businessId !== businessId) continue;
    const name = c.name.trim();
    if (!name || !c.id) continue;
    const key = name.toLocaleLowerCase();
    const g = groups.get(key) ?? { key, name, ids: [], businessIds: [] };
    if (!g.ids.includes(c.id)) g.ids.push(c.id);
    if (!g.businessIds.includes(c.businessId)) g.businessIds.push(c.businessId);
    groups.set(key, g);
  }
  return [...groups.values()].map((g) => ({ ...g, businessCount: g.businessIds.length })).sort((a, b) => a.name.localeCompare(b.name));
}

/**
 * Undo/redo for the editor's document (pure; tested). Typing in one field is one step until the
 * owner pauses: a change with the same `group` within `windowMs` replaces the newest step.
 */
export type History<T> = { past: T[]; present: T; future: T[]; group: string | null; at: number };

export const HISTORY_LIMIT = 100;
export const COALESCE_MS = 1200;

export function initHistory<T>(present: T): History<T> {
  return { past: [], present, future: [], group: null, at: 0 };
}

export function record<T>(h: History<T>, next: T, group: string | null, now = Date.now(), windowMs = COALESCE_MS): History<T> {
  if (Object.is(next, h.present)) return h;
  const merge = group !== null && group === h.group && now - h.at < windowMs && h.past.length > 0;
  const past = merge ? h.past : [...h.past, h.present].slice(-HISTORY_LIMIT);
  return { past, present: next, future: [], group, at: now };
}

export function undo<T>(h: History<T>): History<T> {
  if (!h.past.length) return h;
  const prev = h.past[h.past.length - 1];
  return { past: h.past.slice(0, -1), present: prev, future: [h.present, ...h.future], group: null, at: 0 };
}

export function redo<T>(h: History<T>): History<T> {
  if (!h.future.length) return h;
  const [next, ...rest] = h.future;
  return { past: [...h.past, h.present], present: next, future: rest, group: null, at: 0 };
}

/** Moves one item of a list (drag and drop, move up/down). Out-of-range moves change nothing. */
export function moveItem<T>(list: readonly T[], from: number, to: number): T[] {
  if (from === to || from < 0 || to < 0 || from >= list.length || to >= list.length) return [...list];
  const next = [...list];
  const [it] = next.splice(from, 1);
  next.splice(to, 0, it);
  return next;
}

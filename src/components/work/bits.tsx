import Link from "next/link";
import { StatusPill } from "@/components/admin/ui";
import { PRIORITY_LABELS, STATUS_LABELS } from "@/modules/work/constants";
import type { TaskPriority, TaskStatus } from "@/modules/work/schema";

/** Small shared pieces of the Work screens. */

export type Params = Record<string, string>;

/** A Work URL: keeps the given params, drops empty ones. */
export function workHref(base: string, params: Params): string {
  const u = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) if (v) u.set(k, v);
  const s = u.toString();
  return s ? `${base}?${s}` : base;
}

export function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  return ((parts[0]?.[0] ?? "?") + (parts.length > 1 ? (parts.at(-1)?.[0] ?? "") : "")).toUpperCase();
}

export function Avatar({ name, title }: { name: string; title?: string }) {
  return (
    <span className="w-av" title={title ?? name} aria-label={title ?? name}>
      {initials(name)}
    </span>
  );
}

const PRIORITY_TONE: Record<TaskPriority, string> = { low: "closed", normal: "sent", high: "proposal", urgent: "overdue" };
const STATUS_TONE: Record<TaskStatus, string> = { todo: "new", in_progress: "proposal", done: "paid" };

export function PriorityPill({ priority }: { priority: TaskPriority }) {
  return <StatusPill status={PRIORITY_TONE[priority]} label={PRIORITY_LABELS[priority]} />;
}

export function TaskStatusPill({ status, late }: { status: TaskStatus; late?: boolean }) {
  return late ? <StatusPill status="overdue" label="Delayed" /> : <StatusPill status={STATUS_TONE[status]} label={STATUS_LABELS[status]} />;
}

export function Tabs({ items, current }: { items: Array<{ key: string; label: string; href: string }>; current: string }) {
  return (
    <nav aria-label="Work sections">
      <ul className="w-tabs">
        {items.map((t) => (
          <li key={t.key}>
            <Link href={t.href} aria-current={t.key === current ? "page" : undefined}>
              {t.label}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}

export function Seg({ label, items }: { label: string; items: Array<{ key: string; label: string; href: string; current: boolean; count?: number }> }) {
  return (
    <nav className="seg" aria-label={label}>
      {items.map((i) => (
        <Link
          key={i.key}
          className="sg"
          href={i.href}
          aria-current={i.current ? "page" : undefined}
          aria-pressed={i.current}
          style={{ display: "inline-flex", alignItems: "center", gap: 6, textDecoration: "none" }}
        >
          {i.label}
          {i.count !== undefined ? <span className="a-hint">{i.count}</span> : null}
        </Link>
      ))}
    </nav>
  );
}

export function fmtWhen(d: Date | string): string {
  return new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "Asia/Dhaka" }).format(typeof d === "string" ? new Date(d) : d);
}

import Link from "next/link";
import { LIST_CAP } from "@/lib/admin-lists";

/** Page title row: title, optional lead and actions on the right. */
export function PageHead({ title, lead, children }: { title: string; lead?: React.ReactNode; children?: React.ReactNode }) {
  return (
    <div className="a-head">
      <div>
        <h1 className="a-title">{title}</h1>
        {lead ? <p className="a-lead">{lead}</p> : null}
      </div>
      {children ? <div className="a-head-actions">{children}</div> : null}
    </div>
  );
}

const TONES: Record<string, "ok" | "warn" | "accent" | "danger" | undefined> = {
  published: "ok",
  active: "ok",
  won: "ok",
  draft: "warn",
  new: "accent",
  contacted: "accent",
  proposal: "warn",
  paused: "warn",
  under_review: "warn",
  lost: "danger",
  closed: undefined,
  filled: "ok",
  archived: undefined,
  former: undefined,
  hidden: undefined,
  unlisted: "accent",
  public: "ok",
  // invoices and payment proofs
  sent: undefined,
  proof_received: "accent",
  partially_paid: "warn",
  overdue: "danger",
  paid: "ok",
  void: undefined,
  pending: "accent",
  accepted: "ok",
  rejected: "danger",
  // Shop orders (paid is shared with invoices above).
  placed: "accent",
  confirmed: "warn",
  packed: "warn",
  shipped: "accent",
  delivered: "ok",
  cancelled: "danger",
  returned: "danger",
  granted: "ok",
  unpaid: "warn",
  // team members
  team: "accent",
  invited: "accent",
  on_leave: "warn",
  suspended: "danger",
  // email (delivered, confirmed and cancelled are shared with orders above)
  queued: "accent",
  opened: "ok",
  clicked: "ok",
  delivery_delayed: "warn",
  bounced: "danger",
  complained: "danger",
  failed: "danger",
  suppressed: "warn",
  skipped: undefined,
  unsubscribed: undefined,
  manual: "warn",
};

export function statusLabel(s: string) {
  return s.replace(/_/g, " ").replace(/^./, (c) => c.toUpperCase());
}

export function StatusPill({ status, label }: { status: string; label?: string }) {
  return (
    <span className="a-pill" data-tone={TONES[status]}>
      {label ?? statusLabel(status)}
    </span>
  );
}

export function EmptyState({ children, href, cta, title }: { children: React.ReactNode; href?: string; cta?: string; title?: string }) {
  return (
    <div className="a-empty">
      <span className="a-empty-i" aria-hidden="true">
        <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
          <rect x="3.5" y="4.5" width="17" height="15" rx="3" />
          <path d="M3.5 13.5h4.5l1.5 2.5h5l1.5-2.5h4.5" />
        </svg>
      </span>
      {title ? <p className="a-empty-t">{title}</p> : null}
      <p className="a-empty-b">{children}</p>
      {href && cta ? (
        <Link className="btn bp a-btn" href={href}>
          {cta}
        </Link>
      ) : null}
    </div>
  );
}

/** Status filter links for list pages (?status=...). */
export function StatusFilter({
  base,
  current,
  options,
  counts,
}: {
  base: string;
  current: string;
  options: readonly string[];
  counts: Record<string, number>;
}) {
  const all = ["all", ...options];
  return (
    <nav className="seg" aria-label="Filter by status">
      {all.map((s) => (
        <Link key={s} className="sg" href={s === "all" ? base : `${base}?status=${s}`} aria-current={current === s ? "page" : undefined}>
          {s === "all" ? "All" : statusLabel(s)}
          <span className="a-hint">{s === "all" ? Object.values(counts).reduce((a, b) => a + b, 0) : (counts[s] ?? 0)}</span>
        </Link>
      ))}
    </nav>
  );
}

export function fmtDate(d: Date | string | null | undefined, withTime = false) {
  if (!d) return "";
  const date = typeof d === "string" ? new Date(d.length === 10 ? `${d}T00:00:00Z` : d) : d;
  return new Intl.DateTimeFormat("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
    ...(withTime ? { hour: "2-digit", minute: "2-digit" } : {}),
    timeZone: "Asia/Dhaka",
  }).format(date);
}

/** Says when a list hit LIST_CAP, so older rows aren't silently missing. */
export function ListCapNote({ shown }: { shown: number }) {
  if (shown < LIST_CAP) return null;
  return (
    <p className="a-hint" role="status" style={{ margin: "0 0 12px" }}>
      Showing the newest {LIST_CAP}. Search or filter to find older ones.
    </p>
  );
}

/** Search box for a list page (?q=…), keeping the current status filter. */
export function ListSearch({ base, q, status, view, label, placeholder }: { base: string; q?: string; status?: string; view?: string; label: string; placeholder: string }) {
  return (
    <form role="search" action={base} style={{ display: "flex", gap: 8, flex: "1 1 260px" }}>
      {status ? <input type="hidden" name="status" value={status} /> : null}
      {view ? <input type="hidden" name="view" value={view} /> : null}
      <input className="input" type="search" name="q" defaultValue={q} aria-label={label} placeholder={placeholder} maxLength={80} style={{ flex: 1, minWidth: 0 }} />
      <button type="submit" className="btn bs a-btn">
        Search
      </button>
    </form>
  );
}

/** One-line confirmation after an editor deleted its record and came back to the list. */
export function DeletedNote({ show }: { show: boolean }) {
  if (!show) return null;
  return (
    <p className="a-banner" role="status" data-tone="ok" style={{ margin: "0 0 12px" }}>
      Deleted for good.
    </p>
  );
}

import type { Metadata } from "next";
import Link from "next/link";
import { DeletedNote, PageHead, ListCapNote } from "@/components/admin/ui";
import { requireAdmin } from "@/modules/admin/context";
import { adminCountContacts, adminCountKlaviyo, adminKlaviyoTotals, adminListContacts, parseContactType, parseKlaviyoFilter } from "@/modules/contacts/admin";
import { ContactsTable, ImportButton, KlaviyoSyncButton } from "./contacts-client";
import "./contacts.css";

export const metadata: Metadata = { title: "Contacts" };

const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";

const TABS = [
  { key: "", label: "All" },
  { key: "general", label: "General" },
  { key: "applicant", label: "Applicants" },
  { key: "client", label: "Clients" },
] as const;

/** Held contacts stay in Admin only; everyone else syncs to Klaviyo. */
const KLAVIYO_TABS = [
  { key: "", label: "Any", title: undefined },
  { key: "sync", label: "Klaviyo", title: "Syncs to Klaviyo" },
  { key: "hold", label: "Admin only", title: "Kept out of Klaviyo" },
] as const;

export default async function Page({ searchParams }: PageProps<"/admin/contacts">) {
  const { db } = await requireAdmin("/admin/contacts");
  const sp = await searchParams;
  const type = parseContactType(one(sp.type));
  const q = one(sp.q).trim().slice(0, 80);
  const klaviyo = parseKlaviyoFilter(one(sp.klaviyo));
  const [rows, counts, kCounts, kTotals] = await Promise.all([
    adminListContacts(db, { type, q, klaviyo }),
    adminCountContacts(db, q, klaviyo),
    adminCountKlaviyo(db, { q, type }),
    adminKlaviyoTotals(db),
  ]);
  const total = counts.general + counts.applicant + counts.client;

  const href = (next: { type?: string; klaviyo?: string }) => {
    const u = new URLSearchParams();
    const t = next.type ?? type ?? "";
    const k = next.klaviyo ?? klaviyo ?? "";
    if (t) u.set("type", t);
    if (k) u.set("klaviyo", k);
    if (q) u.set("q", q);
    const s = u.toString();
    return s ? `/admin/contacts?${s}` : "/admin/contacts";
  };
  const exportParams = new URLSearchParams();
  if (type) exportParams.set("type", type);
  if (klaviyo) exportParams.set("klaviyo", klaviyo);
  if (q) exportParams.set("q", q);
  const exportHref = `/api/admin/contacts.csv${exportParams.size ? `?${exportParams}` : ""}`;
  const shownTotal = type ? counts[type] : total;
  const typeWord = TABS.find((t) => t.key === type)?.label.toLowerCase() ?? "contacts";
  const emptyText = () => {
    if (q) return `No contacts match “${q}”.`;
    if (klaviyo === "hold") return `No ${typeWord} kept out of Klaviyo.`;
    if (klaviyo === "sync") return `No ${typeWord} syncing to Klaviyo.`;
    if (type) return `No ${typeWord} yet.`;
    return "No contacts yet. People who apply, write in, order or pay land here, or import a CSV.";
  };

  return (
    <>
      <PageHead title="Contacts" lead="Everyone the studio has been in touch with, in one email list. New people land here on their own from every form, order, invoice and review.">
        <ImportButton />
        <a className="btn bs a-btn" href={exportHref} download>
          Export CSV
        </a>
        <KlaviyoSyncButton total={kTotals.sync} held={kTotals.hold} />
      </PageHead>
      <div className="a-filters">
        <nav className="seg" aria-label="Filter contacts by type">
          {TABS.map((t) => (
            <Link key={t.key} className="sg" href={href({ type: t.key })} aria-current={(type ?? "") === t.key ? "page" : undefined} style={{ display: "inline-flex", alignItems: "center", gap: 6, textDecoration: "none" }}>
              {t.label}
              <span className="a-hint">{t.key ? counts[t.key] : total}</span>
            </Link>
          ))}
        </nav>
        <nav className="seg" aria-label="Filter contacts by Klaviyo">
          {KLAVIYO_TABS.map((t) => (
            <Link
              key={t.key}
              className="sg"
              href={href({ klaviyo: t.key })}
              title={t.title}
              aria-current={(klaviyo ?? "") === t.key ? "page" : undefined}
              style={{ display: "inline-flex", alignItems: "center", gap: 6, textDecoration: "none" }}
            >
              {t.label}
              <span className="a-hint">{t.key ? kCounts[t.key] : kCounts.hold + kCounts.sync}</span>
            </Link>
          ))}
        </nav>
        <form role="search" action="/admin/contacts" className="ct-search">
          {type ? <input type="hidden" name="type" value={type} /> : null}
          {klaviyo ? <input type="hidden" name="klaviyo" value={klaviyo} /> : null}
          <input className="input" type="search" name="q" defaultValue={q} aria-label="Search contacts" placeholder="Name, email or phone" maxLength={80} />
          <button type="submit" className="btn bs a-btn">
            Search
          </button>
        </form>
      </div>
      <ListCapNote shown={rows.length} />
      <DeletedNote show={one(sp.deleted) === "1"} />
      <ContactsTable
        rows={rows.map((r) => ({ ...r, lastSeenAt: r.lastSeenAt.toISOString() }))}
        total={shownTotal}
        empty={emptyText()}
        emptyIcon={q ? "search" : type || klaviyo ? "filter" : "inbox"}
      />
    </>
  );
}

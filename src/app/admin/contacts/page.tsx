import type { Metadata } from "next";
import Link from "next/link";
import { DeletedNote, PageHead, ListCapNote } from "@/components/admin/ui";
import { requireAdmin } from "@/modules/admin/context";
import { adminCountContacts, adminListContacts, parseContactType } from "@/modules/contacts/admin";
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

export default async function Page({ searchParams }: PageProps<"/admin/contacts">) {
  const { db } = await requireAdmin("/admin/contacts");
  const sp = await searchParams;
  const type = parseContactType(one(sp.type));
  const q = one(sp.q).trim().slice(0, 80);
  const [rows, counts] = await Promise.all([adminListContacts(db, { type, q }), adminCountContacts(db, q)]);
  const total = counts.general + counts.applicant + counts.client;

  const href = (t: string) => {
    const u = new URLSearchParams();
    if (t) u.set("type", t);
    if (q) u.set("q", q);
    const s = u.toString();
    return s ? `/admin/contacts?${s}` : "/admin/contacts";
  };
  const exportParams = new URLSearchParams();
  if (type) exportParams.set("type", type);
  if (q) exportParams.set("q", q);
  const exportHref = `/api/admin/contacts.csv${exportParams.size ? `?${exportParams}` : ""}`;
  const shownTotal = type ? counts[type] : total;

  return (
    <>
      <PageHead title="Contacts" lead="Everyone the studio has been in touch with, in one email list. New people land here on their own from every form, order, invoice and review.">
        <ImportButton />
        <a className="btn bs a-btn" href={exportHref} download>
          Export CSV
        </a>
        <KlaviyoSyncButton total={total} />
      </PageHead>
      <div className="a-filters">
        <nav className="seg" aria-label="Filter contacts by type">
          {TABS.map((t) => (
            <Link key={t.key} className="sg" href={href(t.key)} aria-current={(type ?? "") === t.key ? "page" : undefined} style={{ display: "inline-flex", alignItems: "center", gap: 6, textDecoration: "none" }}>
              {t.label}
              <span className="a-hint">{t.key ? counts[t.key] : total}</span>
            </Link>
          ))}
        </nav>
        <form role="search" action="/admin/contacts" className="ct-search">
          {type ? <input type="hidden" name="type" value={type} /> : null}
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
        empty={
          q
            ? `No contacts match “${q}”.`
            : type
              ? `No ${TABS.find((t) => t.key === type)?.label.toLowerCase()} yet.`
              : "No contacts yet. People who apply, write in, order or pay land here, or import a CSV."
        }
        emptyIcon={q ? "search" : type ? "filter" : "inbox"}
      />
    </>
  );
}

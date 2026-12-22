import type { Metadata } from "next";
import Link from "next/link";
import { requireAdmin } from "@/modules/admin/context";
import { listSignatures } from "@/modules/email/composer";
import { DefaultSignatureForm, DeleteSignatureForm } from "../_composer/row-forms";
import { SignatureEditor } from "../_composer/signature-editor";
import { EMPTY_SIGNATURE, type SignatureValues } from "../_composer/signature-values";

export const metadata: Metadata = { title: "Signatures" };

const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";

export default async function Page({ searchParams }: PageProps<"/admin/email/signatures">) {
  const ctx = await requireAdmin("/admin/email/signatures");
  const sp = await searchParams;
  const rows = await listSignatures(ctx.db);
  const want = one(sp.s);
  const current = want === "new" ? null : (rows.find((r) => r.id === want) ?? (want ? null : rows[0] ?? null));
  const initial: SignatureValues = current
    ? {
        id: current.id,
        label: current.label,
        fullName: current.fullName,
        title: current.title,
        company: current.company,
        imageUrl: current.imageUrl,
        imageShape: current.imageShape,
        phone: current.phone,
        email: current.email,
        website: current.website,
        links: current.links,
        socials: current.socials,
        isDefault: current.isDefault,
      }
    : { ...EMPTY_SIGNATURE, isDefault: rows.length === 0 };

  return (
    <>
      {one(sp.deleted) ? (
        <p className="a-banner" data-tone="ok" role="status" style={{ margin: "0 0 20px" }}>
          Signature deleted.
        </p>
      ) : null}
      <div className="ec-sigs">
        <nav className="a-card" aria-label="Signatures">
          <div className="a-card-h">
            <h2>Signatures</h2>
            <Link className="btn bs a-btn a-btn-sm" href="/admin/email/signatures?s=new">
              New
            </Link>
          </div>
          {rows.length ? (
            <ul className="ec-items">
              {rows.map((r) => (
                <li key={r.id} aria-current={r.id === current?.id ? "true" : undefined}>
                  <Link href={`/admin/email/signatures?s=${r.id}`}>
                    <strong>
                      {r.label}
                      {r.isDefault ? <span className="ec-badge">Default</span> : null}
                    </strong>
                    <span>{[r.fullName, r.title].filter(Boolean).join(", ")}</span>
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <p className="e-note">No signatures yet. The first one you save becomes the default for new emails.</p>
          )}
          {current ? (
            <div className="ec-sig-side">
              {!current.isDefault ? <DefaultSignatureForm id={current.id} /> : null}
              <DeleteSignatureForm id={current.id} />
            </div>
          ) : null}
        </nav>
        <SignatureEditor key={current?.id ?? "new"} initial={initial} />
      </div>
    </>
  );
}

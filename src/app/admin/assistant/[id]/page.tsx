import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";
import { PageHead, fmtDate } from "@/components/admin/ui";
import { requireAdmin } from "@/modules/admin/context";
import { getConversation } from "@/modules/assistant/store";
import { DeleteConversation } from "../assistant-forms";

export const metadata: Metadata = { title: "Conversation" };

export default async function Page({ params }: PageProps<"/admin/assistant/[id]">) {
  const { id } = await params;
  const { db } = await requireAdmin(`/admin/assistant/${id}`);
  if (!z.uuid().safeParse(id).success) notFound();
  const c = await getConversation(db, id);
  if (!c) notFound();

  return (
    <>
      <PageHead title="Conversation" lead={`Started ${fmtDate(c.createdAt, true)} · visitor ${c.ipHash.slice(0, 8)} (daily-salted IP hash)`}>
        <DeleteConversation id={c.id} />
      </PageHead>
      {c.leadRef ? (
        <p className="a-banner" data-tone="ok" style={{ margin: "0 0 16px" }}>
          This visitor sent a brief: {c.leadRef}. <Link href={`/admin/inquiries?q=${encodeURIComponent(c.leadRef)}`}>Open in Inquiries</Link>
        </p>
      ) : null}
      <section className="a-card" aria-label="Messages">
        <ol className="a-feed" style={{ listStyle: "none", margin: 0, padding: "8px 24px 20px" }}>
          {c.turns.map((t, i) => (
            <li key={i} style={{ padding: "12px 0", borderBottom: "1px solid var(--line)" }}>
              <span className="a-hint">
                {t.role === "user" ? "Visitor" : `Assistant${t.mode === "llm" ? " (model)" : t.mode === "fallback" ? " (site search)" : ""}`} ·{" "}
                {fmtDate(t.at, true)}
              </span>
              <p style={{ margin: "4px 0 0", whiteSpace: "pre-wrap" }}>{t.content}</p>
              {t.links?.length ? <p className="a-hint" style={{ margin: "4px 0 0" }}>Links: {t.links.join(", ")}</p> : null}
            </li>
          ))}
        </ol>
      </section>
    </>
  );
}

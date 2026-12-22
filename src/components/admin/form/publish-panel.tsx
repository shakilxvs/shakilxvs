"use client";

import Link from "next/link";
import type { RecordKind } from "@/modules/admin/records";
import { RecordActions } from "../records";
import { StatusPill } from "../ui";
import { SubmitButton } from "./editor-form";

/**
 * Right-hand panel of every content editor: status, the save/publish buttons, and links.
 * `status` is the saved status (undefined for a new row).
 */
export function PublishPanel({
  status,
  publicHref,
  updatedAt,
  record,
  children,
}: {
  status?: string;
  /** Saved record: adds Duplicate and Delete. */
  record?: { kind: RecordKind; id: string; noun: string };
  publicHref?: string | null;
  updatedAt?: string | null;
  children?: React.ReactNode;
}) {
  const isNew = !status;
  return (
    <aside className="a-card a-side-panel" aria-label="Publishing">
      <div className="a-card-h">
        <h2>Status</h2>
        <StatusPill status={status ?? "draft"} label={isNew ? "New draft" : undefined} />
      </div>
      <div className="a-fields" style={{ gap: 12 }}>
        {status === "published" ? (
          <>
            <SubmitButton intent="save">Save and update site</SubmitButton>
            <SubmitButton intent="unpublish" variant="bs">
              Unpublish
            </SubmitButton>
          </>
        ) : status === "archived" ? (
          <SubmitButton intent="restore">Restore to drafts</SubmitButton>
        ) : (
          <>
            <SubmitButton intent="publish">Publish</SubmitButton>
            <SubmitButton intent="save" variant="bs">
              Save draft
            </SubmitButton>
          </>
        )}
        {status && status !== "archived" ? (
          <SubmitButton intent="archive" variant="bs" confirm="Archive this item? It is hidden everywhere but kept in history.">
            Archive
          </SubmitButton>
        ) : null}
        {children}
        {status && record?.id ? <RecordActions kind={record.kind} id={record.id} status={status} noun={record.noun} /> : null}
        {status === "published" && publicHref ? (
          <Link href={publicHref} target="_blank" prefetch={false} className="a-hint" style={{ textDecoration: "underline" }}>
            View on the site
          </Link>
        ) : null}
        {updatedAt ? <p className="a-hint" style={{ margin: 0 }}>Last saved {updatedAt}</p> : null}
      </div>
    </aside>
  );
}

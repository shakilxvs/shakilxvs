"use client";

import Link from "next/link";
import type { RecordKind } from "@/modules/admin/records";
import { ActionGroup } from "../controls/action-group";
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
  const primary =
    status === "published" ? (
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
    );
  const pill = (
    <StatusPill
      status={status ?? "draft"}
      label={isNew ? "New draft" : undefined}
    />
  );
  return (
    <>
      <aside className="a-card a-side-panel" aria-label="Publishing">
        <div className="a-card-h">
          <h2>Status</h2>
          {pill}
        </div>
        <div className="a-fields" style={{ gap: 16 }}>
          <div className="a-side-save">
            <ActionGroup label="Save" stack>
              {primary}
            </ActionGroup>
          </div>
          {children}
          {status
            ? (() => {
                const more = (
                  <>
                    {status === "published" && publicHref ? (
                      <Link
                        href={publicHref}
                        target="_blank"
                        prefetch={false}
                        className="btn bs a-btn a-btn-sm"
                      >
                        View on the site
                        <span className="sr-only"> (opens in a new tab)</span>
                      </Link>
                    ) : null}
                    {status !== "archived" ? (
                      <SubmitButton
                        intent="archive"
                        variant="bs"
                        size="sm"
                        confirm="Archive this item? It is hidden everywhere but kept in history."
                      >
                        Archive
                      </SubmitButton>
                    ) : null}
                  </>
                );
                return record?.id ? (
                  <RecordActions
                    kind={record.kind}
                    id={record.id}
                    status={status}
                    noun={record.noun}
                  >
                    {more}
                  </RecordActions>
                ) : (
                  <ActionGroup label="More">{more}</ActionGroup>
                );
              })()
            : null}
          {updatedAt ? (
            <p className="a-hint" style={{ margin: 0 }}>
              Last saved {updatedAt}
            </p>
          ) : null}
        </div>
      </aside>
      {/* Under 1100px the panel drops below the whole form; its save buttons ride in a bar at the
        bottom of the screen instead (and leave the panel, so each exists once). */}
      <div className="a-savebar" role="group" aria-label="Save">
        {pill}
        <div className="a-savebar-btns">{primary}</div>
      </div>
    </>
  );
}

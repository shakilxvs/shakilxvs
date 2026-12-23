"use client";

import { useState } from "react";
import { confirmThenSubmit, type ConfirmOptions } from "@/components/admin/controls/confirm";
import { EditorForm, useFormPending } from "@/components/admin/form/editor-form";
import { remindClientReview, requestClientReview, revokeClientReview } from "@/modules/reviews/admin-actions";

function Button({ children, variant = "bs", confirm }: { children: React.ReactNode; variant?: "bp" | "bs"; confirm: string | ConfirmOptions }) {
  const pending = useFormPending();
  return (
    <button type="submit" className={`btn ${variant} a-btn`} disabled={pending} onClick={confirmThenSubmit(confirm)}>
      {children}
    </button>
  );
}

/** "Request a review" (or a new link, replacing the open one). Asks first: it emails the client. */
export function RequestReviewForm({ clientId, email, replace }: { clientId: string; email: string; replace: boolean }) {
  return (
    <EditorForm action={requestClientReview} aria-label="Request a review">
      <input type="hidden" name="clientId" value={clientId} />
      <Button
        variant={replace ? "bs" : "bp"}
        confirm={{
          title: replace ? `Send ${email} a new review link?` : `Email ${email} a review request?`,
          body: replace
            ? "The link they have now stops working. The new one works once, for 60 days."
            : "They get a personal link that works once, for 60 days. What they send waits in Testimonials for your approval.",
          confirmLabel: replace ? "Send new link" : "Send request",
        }}
      >
        {replace ? "Send a new link" : "Request a review"}
      </Button>
    </EditorForm>
  );
}

export function RemindReviewForm({ requestId, email }: { requestId: string; email: string }) {
  return (
    <EditorForm action={remindClientReview} aria-label="Send a review reminder">
      <input type="hidden" name="requestId" value={requestId} />
      <Button confirm={{ title: `Send ${email} a reminder?`, body: "The same link goes again. It still stops working on the same day.", confirmLabel: "Send reminder" }}>Send reminder</Button>
    </EditorForm>
  );
}

export function RevokeReviewForm({ requestId }: { requestId: string }) {
  return (
    <EditorForm action={revokeClientReview} aria-label="Revoke the review link">
      <input type="hidden" name="requestId" value={requestId} />
      <Button confirm="Revoke this review link? It stops working at once. You can request a new review later.">Revoke link</Button>
    </EditorForm>
  );
}

/** The open link, to paste into a chat or an email of your own. */
export function CopyReviewLink({ url }: { url: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
      <input
        className="input"
        readOnly
        value={url}
        aria-label="Review link"
        data-testid="review-link"
        style={{ flex: "1 1 260px", minWidth: 0 }}
        onFocus={(e) => e.currentTarget.select()}
      />
      <button
        type="button"
        className="btn bs a-btn"
        onClick={() => {
          void navigator.clipboard?.writeText(url).then(
            () => setCopied(true),
            () => setCopied(false),
          );
        }}
      >
        {copied ? "Copied" : "Copy link"}
      </button>
    </div>
  );
}

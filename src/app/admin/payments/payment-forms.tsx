"use client";

import { confirmThenSubmit } from "@/components/admin/controls/confirm";
import { useId, useRef, useState } from "react";
import { EditorForm, useFieldError, useFormPending } from "@/components/admin/form/editor-form";
import { TextArea, TextField } from "@/components/admin/form/fields";
import { emailInvoiceAction, issueDraft, recordPaymentAction, rejectProof, sendReminder, verifyProof, voidInvoiceAction } from "@/modules/payments/admin-actions";
import { REJECT_MESSAGES, REJECT_REASONS } from "@/modules/payments/status";

function Submit({ children, variant = "bp", confirm }: { children: React.ReactNode; variant?: "bp" | "bs"; confirm?: string }) {
  const pending = useFormPending();
  return (
    <button
      type="submit"
      className={`btn ${variant} a-btn`}
      disabled={pending}
      onClick={confirm ? confirmThenSubmit(confirm) : undefined}
    >
      {pending ? "Working…" : children}
    </button>
  );
}

// ---------------------------------------------------------------- verify

type VerifyProps = {
  submissionId: string;
  amount: string;
  amountLabel: string;
  currency: string;
  today: string;
  sentOn: string;
  method: string;
  client: string;
  invoiceNumber: string;
  willPay: boolean;
};

function VerifyFields(p: VerifyProps) {
  const [checks, setChecks] = useState([false, false, false]);
  const [hint, setHint] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null);
  const pending = useFormPending();
  const e1 = useFieldError("checkMoney");
  const e2 = useFieldError("checkAmount");
  const e3 = useFieldError("checkRef");
  const error = e1 ?? e2 ?? e3;
  const all = checks.every(Boolean);
  const labels = [
    `The money is in my ${p.method} account (checked in the app or bank, not from the screenshot).`,
    `The amount that arrived matches ${p.amountLabel}, or I changed it below.`,
    `The reference or transaction ID matches ${p.invoiceNumber}.`,
  ];
  const names = ["checkMoney", "checkAmount", "checkRef"];
  return (
    <>
      <h3>Before you confirm</h3>
      <ul className="p-checks">
        {labels.map((l, i) => (
          <li key={names[i]}>
            <label className="a-check">
              <input
                type="checkbox"
                name={names[i]}
                checked={checks[i]}
                onChange={() => {
                  const next = checks.slice();
                  next[i] = !next[i];
                  setChecks(next);
                  setHint(false);
                }}
              />
              <span>{l}</span>
            </label>
          </li>
        ))}
      </ul>
      <div className="p-row">
        <TextField name="amount" label={`Amount received (${p.currency})`} defaultValue={p.amount} maxLength={20} />
        <TextField name="receivedOn" label="Arrived on" type="date" defaultValue={p.sentOn || p.today} />
      </div>
      <TextField name="note" label="Note (optional)" maxLength={500} />
      {error ? <p className="a-err">{error}</p> : null}
      <div className="p-actions" style={{ marginTop: 12 }}>
        <button
          type="button"
          className="btn bp a-btn"
          aria-disabled={!all || pending}
          onClick={() => {
            if (!all) return setHint(true);
            dialog.current?.showModal();
          }}
        >
          Confirm payment
        </button>
        <p className="a-hint" aria-live="polite" style={{ margin: 0, textAlign: "center" }}>
          {all ? "All checks ticked." : hint ? "Tick all three checks first." : "Tick the three checks to unlock."}
        </p>
      </div>
      <dialog ref={dialog} className="p-dialog" aria-labelledby={`${p.submissionId}-dlg`}>
        <h2 id={`${p.submissionId}-dlg`}>
          Confirm {p.amountLabel} from {p.client}?
        </h2>
        <p style={{ margin: 0 }}>Only if the money is in your {p.method} account. This will:</p>
        <ul>
          <li>Record a verified payment</li>
          <li>{p.willPay ? `Mark ${p.invoiceNumber} paid` : `Lower what is still due on ${p.invoiceNumber}`}</li>
          <li>Email the client a receipt</li>
          <li>Log it under your name</li>
        </ul>
        <div style={{ display: "flex", gap: 10, justifyContent: "flex-end", flexWrap: "wrap" }}>
          <button type="button" className="btn bs a-btn" onClick={() => dialog.current?.close()}>
            Cancel
          </button>
          <button type="submit" className="btn bp a-btn" disabled={pending} onClick={() => setTimeout(() => dialog.current?.close(), 0)}>
            Yes, confirm payment
          </button>
        </div>
      </dialog>
    </>
  );
}

export function VerifyForm(p: VerifyProps) {
  return (
    <EditorForm action={verifyProof} aria-label="Confirm payment">
      <input type="hidden" name="submissionId" value={p.submissionId} />
      <VerifyFields {...p} />
    </EditorForm>
  );
}

// ---------------------------------------------------------------- reject

function RejectFields({ submissionId }: { submissionId: string }) {
  const [reason, setReason] = useState<(typeof REJECT_REASONS)[number]>(REJECT_REASONS[0]);
  const [message, setMessage] = useState(REJECT_MESSAGES[REJECT_REASONS[0]]);
  const id = useId();
  const error = useFieldError("message");
  return (
    <>
      <input type="hidden" name="submissionId" value={submissionId} />
      <fieldset className="p-radios">
        <legend>Why reject it?</legend>
        {REJECT_REASONS.map((r) => (
          <label key={r} className="a-check">
            <input
              type="radio"
              name="reason"
              value={r}
              checked={reason === r}
              onChange={() => {
                setReason(r);
                setMessage(REJECT_MESSAGES[r]);
              }}
            />
            <span>{r}</span>
          </label>
        ))}
      </fieldset>
      <div className="field">
        <label htmlFor={id}>Message to the client</label>
        <textarea
          id={id}
          className="input"
          name="message"
          rows={4}
          maxLength={1000}
          value={message}
          onChange={(e) => setMessage(e.target.value)}
          aria-invalid={error ? true : undefined}
        />
        {error ? <p className="a-err">{error}</p> : null}
      </div>
      <p className="a-hint" style={{ margin: "8px 0 12px" }}>
        Stays unpaid. The client can send new proof.
      </p>
      <Submit variant="bs">Send rejection</Submit>
    </>
  );
}

export function RejectForm({ submissionId }: { submissionId: string }) {
  return (
    <details>
      <summary className="btn bs a-btn" style={{ width: "100%", justifyContent: "center", listStyle: "none", cursor: "pointer" }}>
        Reject with reason
      </summary>
      <div style={{ marginTop: 14 }}>
        <EditorForm action={rejectProof} aria-label="Reject proof">
          <RejectFields submissionId={submissionId} />
        </EditorForm>
      </div>
    </details>
  );
}

// ---------------------------------------------------------------- no proof yet

export function CopyLink({ url }: { url: string }) {
  const [done, setDone] = useState(false);
  return (
    <button
      type="button"
      className="btn bs a-btn"
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(url);
          setDone(true);
          setTimeout(() => setDone(false), 2000);
        } catch {
          window.prompt("Copy the pay link:", url);
        }
      }}
    >
      <span aria-live="polite">{done ? "Copied" : "Copy pay link"}</span>
    </button>
  );
}

export function ReminderForm({ id, disabled }: { id: string; disabled?: string | null }) {
  return (
    <EditorForm action={sendReminder} aria-label="Send reminder">
      <input type="hidden" name="id" value={id} />
      {disabled ? (
        <p className="a-hint" style={{ margin: 0 }}>
          {disabled}
        </p>
      ) : (
        <Submit variant="bs" confirm="Email the client a reminder with the pay link?">
          Send reminder
        </Submit>
      )}
    </EditorForm>
  );
}

/** Email the invoice, or only its pay link, to any address (with optional Cc and a note). Sending again is fine. */
export function EmailInvoiceForm({ id, clientEmail, sentBefore }: { id: string; clientEmail: string; sentBefore: boolean }) {
  const [mode, setMode] = useState<"invoice" | "link">("invoice");
  return (
    <details>
      <summary className="btn bs a-btn" style={{ width: "100%", justifyContent: "center", listStyle: "none", cursor: "pointer" }}>
        {sentBefore ? "Email again…" : "Email invoice…"}
      </summary>
      <div style={{ marginTop: 14 }}>
        <EditorForm action={emailInvoiceAction} aria-label="Email invoice">
          <input type="hidden" name="id" value={id} />
          <TextField
            name="to"
            label="To"
            defaultValue={clientEmail}
            maxLength={2000}
            hint="Any address, not only the client's. Separate several with commas."
          />
          <TextField name="cc" label="Cc (optional)" maxLength={2000} />
          <fieldset className="p-mode" style={{ border: 0, padding: 0, margin: "4px 0 12px" }}>
            <legend style={{ fontWeight: 600, marginBottom: 8 }}>What to send</legend>
            <label style={{ display: "flex", gap: 8, alignItems: "flex-start", marginBottom: 6 }}>
              <input type="radio" name="mode" value="invoice" checked={mode === "invoice"} onChange={() => setMode("invoice")} />
              <span>The invoice: amount, due date, every line and a Pay invoice button</span>
            </label>
            <label style={{ display: "flex", gap: 8, alignItems: "flex-start" }}>
              <input type="radio" name="mode" value="link" checked={mode === "link"} onChange={() => setMode("link")} />
              <span>Just the pay link: amount, due date and the button</span>
            </label>
          </fieldset>
          <TextArea name="message" label="Note (optional)" rows={3} maxLength={2000} hint="Shown above the summary, e.g. who it's for or what it covers." />
          <div style={{ marginTop: 12 }}>
            <Submit confirm="Send this invoice email now? It doesn't change the invoice's status.">Send email</Submit>
          </div>
        </EditorForm>
      </div>
    </details>
  );
}

export function RecordPaymentForm({
  invoiceId,
  currency,
  due,
  today,
  methods,
}: {
  invoiceId: string;
  currency: string;
  due: string;
  today: string;
  methods: { value: string; label: string }[];
}) {
  return (
    <details>
      <summary className="btn bs a-btn" style={{ width: "100%", justifyContent: "center", listStyle: "none", cursor: "pointer" }}>
        Record a payment
      </summary>
      <div style={{ marginTop: 14 }}>
        <p className="a-hint" style={{ margin: "0 0 12px" }}>
          For money that arrived without a proof upload. Check your account first: this records a verified payment and emails a receipt.
        </p>
        <EditorForm action={recordPaymentAction} aria-label="Record a payment">
          <input type="hidden" name="invoiceId" value={invoiceId} />
          <div className="p-row">
            <TextField name="amount" label={`Amount (${currency})`} defaultValue={due} maxLength={20} />
            <TextField name="receivedOn" label="Arrived on" type="date" defaultValue={today} />
          </div>
          <MethodSelect methods={methods} />
          <TextField name="reference" label="Reference or transaction ID" maxLength={120} />
          <TextArea name="note" label="Note (optional)" rows={2} maxLength={500} />
          <div style={{ marginTop: 12 }}>
            <Submit confirm="Record this payment? It counts as verified and the client gets a receipt.">Record payment</Submit>
          </div>
        </EditorForm>
      </div>
    </details>
  );
}

function MethodSelect({ methods }: { methods: { value: string; label: string }[] }) {
  const id = useId();
  const error = useFieldError("method");
  return (
    <div className="field">
      <label htmlFor={id}>Method</label>
      <select id={id} className="input" name="method" defaultValue={methods[0]?.value}>
        {methods.map((m) => (
          <option key={m.value} value={m.value}>
            {m.label}
          </option>
        ))}
        <option value="other">Other</option>
      </select>
      {error ? <p className="a-err">{error}</p> : null}
    </div>
  );
}

// ---------------------------------------------------------------- invoice lifecycle

export function IssueForm({ id }: { id: string }) {
  return (
    <EditorForm action={issueDraft} aria-label="Issue invoice">
      <input type="hidden" name="id" value={id} />
      <Submit confirm="Issue this invoice? The client gets an email with the pay link, and the lines can't be edited after this.">Issue and email client</Submit>
    </EditorForm>
  );
}

export function VoidForm({ id }: { id: string }) {
  return (
    <details>
      <summary className="btn bs a-btn" style={{ width: "100%", justifyContent: "center", listStyle: "none", cursor: "pointer" }}>
        Void invoice
      </summary>
      <div style={{ marginTop: 14 }}>
        <EditorForm action={voidInvoiceAction} aria-label="Void invoice">
          <input type="hidden" name="id" value={id} />
          <TextField name="reason" label="Reason" required maxLength={300} />
          <div style={{ marginTop: 12 }}>
            <Submit variant="bs" confirm="Void this invoice? Its pay page stops taking proofs. This can't be undone.">
              Void
            </Submit>
          </div>
        </EditorForm>
      </div>
    </details>
  );
}

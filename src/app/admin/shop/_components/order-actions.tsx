"use client";

import { EditorForm, SubmitButton } from "@/components/admin/form/editor-form";
import { CheckboxField, TextArea } from "@/components/admin/form/fields";
import { updateOrder } from "@/modules/shop/admin-actions";
import type { OrderStatus } from "@/modules/shop/schema";

const VERB: Record<OrderStatus, string> = {
  placed: "Mark placed",
  confirmed: "Confirm order",
  packed: "Mark packed",
  shipped: "Mark shipped",
  delivered: "Mark delivered",
  cancelled: "Cancel order",
  returned: "Mark returned",
  granted: "Grant download",
};

const CONFIRM: Partial<Record<OrderStatus, string>> = {
  cancelled: "Cancel this order? Stock taken on confirm goes back, and the buyer is emailed.",
  returned: "Mark this order returned? The buyer is emailed. Restock items by hand if they are sellable.",
};

/** The order page's actions: next status buttons, mark paid, and a note. */
export function OrderActions({ id, next, canPay }: { id: string; next: OrderStatus[]; canPay: boolean }) {
  return (
    <>
      <EditorForm action={updateOrder} aria-label="Move the order">
        <input type="hidden" name="id" value={id} />
        <div className="a-fields" style={{ gap: 12, padding: "12px 0 0" }}>
          {next.length || canPay ? (
            <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
              {next
                .filter((s) => s !== "cancelled" && s !== "returned")
                .map((s) => (
                  <SubmitButton key={s} intent={s}>
                    {VERB[s]}
                  </SubmitButton>
                ))}
              {canPay ? (
                <SubmitButton intent="paid" variant="bs" confirm="Mark this order paid? Digital items are released and emailed.">
                  Mark paid
                </SubmitButton>
              ) : null}
              {next
                .filter((s) => s === "cancelled" || s === "returned")
                .map((s) => (
                  <SubmitButton key={s} intent={s} variant="bs" confirm={CONFIRM[s]}>
                    {VERB[s]}
                  </SubmitButton>
                ))}
            </div>
          ) : (
            <p className="a-hint" style={{ margin: 0 }}>
              This order is closed. Nothing more to do.
            </p>
          )}
          <p className="a-hint" style={{ margin: 0 }}>
            Confirming takes the items out of stock. The buyer gets an email at each step.
          </p>
        </div>
      </EditorForm>
      <EditorForm action={updateOrder} aria-label="Add a note">
        <input type="hidden" name="id" value={id} />
        <div className="a-fields" style={{ gap: 12, padding: "12px 0 0" }}>
          <TextArea name="note" label="Note" hint="Courier, tracking number, a call you made…" rows={3} maxLength={1000} />
          <CheckboxField name="public" label="Show on the buyer's tracker" hint="Off: only admins see it." />
          <div>
            <SubmitButton intent="note" variant="bs">
              Add note
            </SubmitButton>
          </div>
        </div>
      </EditorForm>
    </>
  );
}

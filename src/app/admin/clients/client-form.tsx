"use client";

import {
  EditorForm,
  SubmitButton,
  useFormPending,
} from "@/components/admin/form/editor-form";
import {
  SelectField,
  TextArea,
  TextField,
} from "@/components/admin/form/fields";
import { archiveClient, saveClient } from "@/modules/payments/admin-actions";

export type ClientValues = {
  id: string;
  name: string;
  company: string;
  email: string;
  phone: string;
  country: string;
  address: string;
  notes: string;
  inquiryId: string;
};

export function ClientForm({
  v,
  inquiries,
}: {
  v: ClientValues;
  inquiries: { id: string; label: string }[];
}) {
  return (
    <EditorForm action={saveClient} aria-label="Client">
      <input type="hidden" name="id" value={v.id} />
      <div className="a-editor">
        <div className="a-stack">
          <section className="a-card">
            <div className="a-card-h">
              <h2>Billing details</h2>
            </div>
            <div className="a-card-b a-stack">
              <TextField
                name="name"
                label="Name"
                required
                defaultValue={v.name}
                maxLength={120}
              />
              <TextField
                name="company"
                label="Company"
                defaultValue={v.company}
                maxLength={120}
              />
              <TextField
                name="email"
                label="Billing email"
                type="email"
                required
                hint="Invoices, receipts and reminders go here."
                defaultValue={v.email}
                maxLength={200}
              />
              <TextField
                name="phone"
                label="Phone"
                defaultValue={v.phone}
                maxLength={40}
              />
              <TextField
                name="country"
                label="Country"
                defaultValue={v.country}
                maxLength={60}
              />
              <TextArea
                name="address"
                label="Billing address"
                defaultValue={v.address}
                rows={3}
                maxLength={400}
              />
            </div>
          </section>
          <section className="a-card">
            <div className="a-card-h">
              <h2>Private notes</h2>
            </div>
            <div className="a-card-b">
              <TextArea
                name="notes"
                label="Notes"
                hint="Only you see these."
                defaultValue={v.notes}
                rows={4}
                maxLength={2000}
              />
            </div>
          </section>
        </div>
        <aside className="a-stack a-side-panel">
          <section className="a-card">
            <div className="a-card-h">
              <h2>Came from</h2>
            </div>
            <div className="a-card-b">
              <SelectField
                name="inquiryId"
                label="Inquiry (optional)"
                defaultValue={v.inquiryId}
                options={[
                  { value: "", label: "None" },
                  ...inquiries.map((i) => ({ value: i.id, label: i.label })),
                ]}
              />
            </div>
          </section>
          <section className="a-card">
            <div className="a-card-b" style={{ padding: 20 }}>
              <SubmitButton intent="save">
                {v.id ? "Save client" : "Create client"}
              </SubmitButton>
            </div>
          </section>
        </aside>
      </div>
    </EditorForm>
  );
}

function ArchiveButton({ archived }: { archived: boolean }) {
  const pending = useFormPending();
  return (
    <button
      type="submit"
      className="btn bs a-btn"
      disabled={pending}
      style={{ width: "100%" }}
      onClick={(e) => {
        if (
          !archived &&
          !window.confirm(
            "Archive this client? Their invoices are kept, and you can restore them later.",
          )
        )
          e.preventDefault();
      }}
    >
      {archived ? "Restore client" : "Archive client"}
    </button>
  );
}

export function ArchiveClient({
  id,
  archived,
}: {
  id: string;
  archived: boolean;
}) {
  return (
    <EditorForm
      action={archiveClient}
      aria-label={archived ? "Restore" : "Archive"}
    >
      <input type="hidden" name="id" value={id} />
      <input
        type="hidden"
        name="archive"
        value={archived ? "unarchive" : "archive"}
      />
      <ArchiveButton archived={archived} />
    </EditorForm>
  );
}

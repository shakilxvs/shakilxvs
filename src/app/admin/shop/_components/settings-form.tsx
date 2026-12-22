"use client";

import { EditorForm, SubmitButton } from "@/components/admin/form/editor-form";
import { SelectField, TextField } from "@/components/admin/form/fields";
import { saveShopSettings } from "@/modules/shop/admin-actions";
import { CURRENCIES } from "@/modules/shop/money";
import { ZonesField, type ZoneRow } from "./zones-field";

export function SettingsForm({ v }: { v: { currency: string; lowStockAt: number; codNote: string; zones: ZoneRow[] } }) {
  return (
    <EditorForm action={saveShopSettings} aria-label="Shop settings">
      <div className="a-fields">
        <div className="a-row2">
          <SelectField name="currency" label="Currency" defaultValue={v.currency} options={CURRENCIES.map((c) => ({ value: c, label: c }))} />
          <TextField name="lowStockAt" label="Low stock at" type="number" min={0} hint="Variants at or below this show “Only a few left” and appear on the dashboard." defaultValue={v.lowStockAt} />
        </div>
        <TextField
          name="codNote"
          label="Cash on delivery note"
          hint="One line at checkout and in the shop footer."
          placeholder="Pay the courier in cash when your order arrives."
          defaultValue={v.codNote}
          maxLength={200}
        />
        <ZonesField defaultValue={v.zones} />
        <div>
          <SubmitButton intent="save">Save settings</SubmitButton>
        </div>
      </div>
    </EditorForm>
  );
}

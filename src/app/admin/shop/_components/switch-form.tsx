"use client";

import { EditorForm, SubmitButton } from "@/components/admin/form/editor-form";
import { setShopEnabled } from "@/modules/shop/admin-actions";

/** The shop's on/off switch. Off: every /shop page says "Opening soon" and no link to it appears anywhere. */
export function SwitchForm({ enabled }: { enabled: boolean }) {
  return (
    <EditorForm action={setShopEnabled} aria-label="Shop switch">
      {enabled ? null : <input type="hidden" name="enabled" value="on" />}
      <div style={{ display: "flex", alignItems: "center", gap: 16, flexWrap: "wrap" }}>
        <p style={{ margin: 0, flex: "1 1 320px" }}>
          {enabled ? (
            <>
              <strong>The shop is open.</strong> Its link is in the site footer, sitemap and llms.txt.
            </>
          ) : (
            <>
              <strong>The shop is closed.</strong> Every shop page says &ldquo;Opening soon&rdquo;, and no link to it appears on the site.
            </>
          )}
        </p>
        <SubmitButton intent="switch" variant={enabled ? "bs" : "bp"} confirm={enabled ? "Close the shop? Its pages will say “Opening soon” and its link disappears." : undefined}>
          {enabled ? "Close the shop" : "Open the shop"}
        </SubmitButton>
      </div>
    </EditorForm>
  );
}

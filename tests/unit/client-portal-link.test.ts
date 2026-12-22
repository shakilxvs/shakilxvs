import { describe, expect, it } from "vitest";
import { DEFAULT_FOOTER, visibleFooterColumns, withoutClosedPortal } from "@/modules/site/globals";

// "Client login" leads to a portal no visitor can enter until a client account exists (QA-PUBLIC).
describe("client portal links", () => {
  const links = [
    { label: "Pay an invoice", href: "/pay" },
    { label: "Client login", href: "/portal" },
    { label: "Invoices", href: "https://shakilxvs.com/portal/invoices" },
  ];

  it("hides portal links until a client account exists", () => {
    expect(withoutClosedPortal(links, false).map((l) => l.label)).toEqual(["Pay an invoice"]);
    expect(withoutClosedPortal(links, true)).toEqual(links);
  });

  it("applies to the footer columns", () => {
    const hrefs = (open: boolean) => visibleFooterColumns(DEFAULT_FOOTER, true, "/shop", open).flatMap((c) => c.links.map((l) => l.href));
    expect(hrefs(false)).not.toContain("/portal");
    expect(hrefs(true)).toContain("/portal");
  });
});

import type { EmailBrand } from "../../../emails/_components/brand";

/**
 * Email → Templates → Shared footer: switches that hide a footer line in emails only (the website
 * keeps it). Stored in the `_layout` email text as "off"; missing means on, so nothing changes
 * until the owner turns one off. The company name, site link, Privacy and the "You're getting
 * this because…" line always stay.
 */
export const FOOTER_SWITCHES = ["show_tagline", "show_address", "show_email", "show_phone", "show_socials"] as const;
export type FooterSwitch = (typeof FOOTER_SWITCHES)[number];

/** The brand with switched-off lines removed. Blank, not the built-in default, so nothing comes back. */
export function applyFooterSwitches(brand: EmailBrand, layout: Record<string, string> | undefined): EmailBrand {
  const off = (k: FooterSwitch) => layout?.[k] === "off";
  return {
    ...brand,
    tagline: off("show_tagline") ? "" : brand.tagline,
    addressLines: off("show_address") ? [] : brand.addressLines,
    email: off("show_email") ? "" : brand.email,
    phone: off("show_phone") ? "" : brand.phone,
    socials: off("show_socials") ? [] : brand.socials,
  };
}

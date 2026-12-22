/** Brand tokens for email. Plain hex: email clients don't support CSS variables. */
export const brand = {
  ink: "#14112B",
  violet: "#5B4BC8",
  paper: "#FAF8FF",
  white: "#FFFFFF",
  /** Secondary text on paper/white (contrast above 6:1). */
  muted: "#5E5A78",
  line: "#E6E1F5",
  /** Soft violet panel for highlighted facts. */
  tint: "#EFECFB",
} as const;

/** Dark palette for clients that honour prefers-color-scheme (Apple Mail, iOS, some Outlook). */
export const dark = {
  paper: "#0F0D20",
  card: "#1C1838",
  ink: "#F3F1FF",
  muted: "#C4BFDD",
  line: "#2E2950",
  tint: "#25204A",
  link: "#B9AFFF",
  violet: "#9D90F2",
} as const;

/** The media query the dark styles sit in. */
export const DARK_MEDIA = "@media (prefers-color-scheme: dark)";

/**
 * Class-based dark overrides. Inline styles stay the light default, so clients without media
 * queries see light. React Email's Body repeats its background on an inner <td>, hence the
 * child selector.
 */
export const DARK_CSS = `${DARK_MEDIA}{
.sx-body,.sx-body>table>tbody>tr>td{background-color:${dark.paper}!important}
.sx-card{background-color:${dark.card}!important;border-color:${dark.line}!important}
.sx-ink{color:${dark.ink}!important}
.sx-muted{color:${dark.muted}!important}
.sx-tint{background-color:${dark.tint}!important}
.sx-link{color:${dark.link}!important}
.sx-btn{background-color:${dark.violet}!important;color:${brand.ink}!important}
.sx-rule{border-color:${dark.line}!important}
}`;

export const fontStack =
  "-apple-system, BlinkMacSystemFont, 'Segoe UI', Inter, Roboto, Helvetica, Arial, sans-serif";

/**
 * Absolute origin for images and links. Email clients need absolute URLs, so this falls back to
 * the production domain rather than localhost.
 */
export function siteOrigin(): string {
  const explicit = process.env.NEXT_PUBLIC_SITE_URL;
  if (explicit) return explicit.replace(/\/$/, "");
  if (process.env.VERCEL_URL && process.env.VERCEL_ENV !== "production") return `https://${process.env.VERCEL_URL}`;
  return "https://shakilxvs.com";
}

/** The logo mark (ink square with the white mark), PNG for email client support. */
export function logoUrl(): string {
  return `${siteOrigin()}/icons/icon-192.png`;
}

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

/**
 * Link and social icons, picked from the address. Our own line drawings (no icon font, no brand
 * kit download): one 24-unit grid, 1.8 stroke, currentColor, so they take the theme's colour.
 */

export type Platform = { key: string; name: string };

const HOSTS: [RegExp, Platform][] = [
  [/(^|\.)instagram\.com$/, { key: "instagram", name: "Instagram" }],
  [/(^|\.)linkedin\.com$|(^|\.)lnkd\.in$/, { key: "linkedin", name: "LinkedIn" }],
  [/(^|\.)(x|twitter)\.com$/, { key: "x", name: "X" }],
  [/(^|\.)github\.com$/, { key: "github", name: "GitHub" }],
  [/(^|\.)gitlab\.com$/, { key: "github", name: "GitLab" }],
  [/(^|\.)(youtube\.com|youtu\.be)$/, { key: "youtube", name: "YouTube" }],
  [/(^|\.)tiktok\.com$/, { key: "tiktok", name: "TikTok" }],
  [/(^|\.)(facebook\.com|fb\.com|fb\.me)$/, { key: "facebook", name: "Facebook" }],
  [/(^|\.)dribbble\.com$/, { key: "dribbble", name: "Dribbble" }],
  [/(^|\.)behance\.net$/, { key: "behance", name: "Behance" }],
  [/(^|\.)(wa\.me|whatsapp\.com)$/, { key: "whatsapp", name: "WhatsApp" }],
  [/(^|\.)(t\.me|telegram\.me|telegram\.org)$/, { key: "telegram", name: "Telegram" }],
  [/(^|\.)spotify\.com$/, { key: "spotify", name: "Spotify" }],
  [/(^|\.)medium\.com$/, { key: "medium", name: "Medium" }],
  [/(^|\.)substack\.com$/, { key: "substack", name: "Substack" }],
  [/(^|\.)figma\.com$/, { key: "figma", name: "Figma" }],
  [/(^|\.)(calendly\.com|cal\.com|savvycal\.com|zcal\.co)$/, { key: "calendar", name: "Booking" }],
  [/(^|\.)threads\.(net|com)$/, { key: "threads", name: "Threads" }],
  [/(^|\.)pinterest\.[a-z.]+$/, { key: "pinterest", name: "Pinterest" }],
  [/(^|\.)bsky\.app$/, { key: "bluesky", name: "Bluesky" }],
  [/(^|\.)(discord\.gg|discord\.com)$/, { key: "chat", name: "Discord" }],
  [/(^|\.)twitch\.tv$/, { key: "chat", name: "Twitch" }],
  [/(^|\.)(mastodon\.social|mastodon\.online|hachyderm\.io)$/, { key: "chat", name: "Mastodon" }],
  [/(^|\.)(soundcloud\.com|music\.apple\.com)$/, { key: "music", name: "Music" }],
  [/(^|\.)(notion\.so|notion\.site)$/, { key: "doc", name: "Notion" }],
  [/(^|\.)(docs\.google\.com|drive\.google\.com)$/, { key: "doc", name: "Google Drive" }],
  // The studio's own pages are websites: the globe, like any other site.
  [/(^|\.)shakilxvs\.com$/, { key: "link", name: "shakilxvs" }],
];

export function detectPlatform(url: string): Platform {
  if (url.startsWith("mailto:")) return { key: "mail", name: "Email" };
  if (url.startsWith("tel:")) return { key: "phone", name: "Phone" };
  if (url.startsWith("sms:")) return { key: "chat", name: "Message" };
  let host = "";
  try {
    host = new URL(url).hostname.toLowerCase().replace(/^www\./, "");
  } catch {
    return { key: "link", name: "Link" };
  }
  for (const [re, p] of HOSTS) if (re.test(host)) return p;
  return { key: "link", name: host || "Link" };
}

/** The host shown under a link title: "github.com/alice". */
export function displayUrl(url: string): string {
  if (url.startsWith("mailto:")) return url.slice(7);
  if (url.startsWith("tel:")) return url.slice(4);
  try {
    const u = new URL(url);
    const path = u.pathname === "/" ? "" : u.pathname.replace(/\/$/, "");
    return `${u.hostname.replace(/^www\./, "")}${path}`.slice(0, 48);
  } catch {
    return url.slice(0, 48);
  }
}

const D: Record<string, React.ReactNode> = {
  instagram: (
    <>
      <rect x="3.5" y="3.5" width="17" height="17" rx="5" />
      <circle cx="12" cy="12" r="4" />
      <circle cx="17.2" cy="6.8" r="0.6" fill="currentColor" />
    </>
  ),
  linkedin: (
    <>
      <rect x="3.5" y="3.5" width="17" height="17" rx="3" />
      <path d="M8 10.5V16.5M8 7.6v.1M11.5 16.5v-6M11.5 13c0-1.6 1-2.6 2.4-2.6s2.1 1 2.1 2.6v3.5" />
    </>
  ),
  x: <path d="M5 4.5l14 15M19 4.5l-14 15" />,
  github: <path d="M8.5 8L4.5 12l4 4M15.5 8l4 4-4 4M13.5 5.5l-3 13" />,
  youtube: (
    <>
      <rect x="2.8" y="5.5" width="18.4" height="13" rx="4" />
      <path d="M10.3 9.4v5.2l4.4-2.6z" fill="currentColor" />
    </>
  ),
  tiktok: <path d="M14 3.5v11.2a3.8 3.8 0 1 1-3.8-3.8M14 3.5c.4 2.6 2.2 4.4 5 4.6" />,
  facebook: <path d="M14.5 21v-8h3l.5-3.5h-3.5V7.8c0-1 .4-1.8 1.9-1.8h1.7V3.1c-.6-.1-1.7-.2-2.8-.2-2.7 0-4.3 1.6-4.3 4.6v2H8V13h3v8" />,
  dribbble: (
    <>
      <circle cx="12" cy="12" r="8.5" />
      <path d="M8.3 4.4c3.2 3.9 5.6 9 6.9 15.3M3.6 10.4c5.4.4 10.3-.6 14.3-3.6M5.4 17.6c3.3-4 8.1-5.6 14.8-4.7" />
    </>
  ),
  behance: <path d="M3 7h4.6a2.4 2.4 0 0 1 0 4.8H3zM3 11.8h5.1a2.6 2.6 0 0 1 0 5.2H3zM3 7v10M13.6 13.4h7a3.5 3.5 0 1 0-1 2.7M14.5 7.5h5" />,
  whatsapp: (
    <>
      <path d="M4 20l1.2-4.1A8.5 8.5 0 1 1 8.4 19z" />
      <path d="M9 8.6c0 3.4 2.9 6.4 6.4 6.4l.9-1.7-2-.9-.9.8a4.5 4.5 0 0 1-2.6-2.6l.8-.9-.9-2z" />
    </>
  ),
  telegram: <path d="M20.5 4L3.5 11l5.6 2 2 5.5 3-3.3 4.4 3.3zM9.1 13l8-6.1-5.7 7.4" />,
  spotify: (
    <>
      <circle cx="12" cy="12" r="8.5" />
      <path d="M7.3 9.4c3.3-1 6.9-.6 9.6 1M7.8 12.4c2.6-.7 5.4-.4 7.6.9M8.3 15.2c2-.5 4-.3 5.7.7" />
    </>
  ),
  medium: (
    <>
      <ellipse cx="7.5" cy="12" rx="4.5" ry="5" />
      <ellipse cx="16" cy="12" rx="2.2" ry="4.6" />
      <path d="M20.5 7.6v8.8" />
    </>
  ),
  substack: <path d="M5 4.5h14M5 8h14M5 11.5h14v9l-7-3.8-7 3.8z" />,
  figma: (
    <>
      <path d="M12 3.5H9a2.8 2.8 0 0 0 0 5.6h3zM12 3.5h3a2.8 2.8 0 0 1 0 5.6h-3zM12 9.1H9a2.8 2.8 0 0 0 0 5.6h3zM12 14.7H9a2.8 2.8 0 1 0 3 2.8z" />
      <circle cx="15" cy="11.9" r="2.8" />
    </>
  ),
  calendar: (
    <>
      <rect x="3.5" y="5" width="17" height="15.5" rx="3" />
      <path d="M3.5 10h17M8 3v4M16 3v4M8.5 14h2M13.5 14h2M8.5 17h2" />
    </>
  ),
  threads: (
    <>
      <circle cx="12" cy="12" r="3.6" />
      <path d="M15.6 12v1.4a2.6 2.6 0 0 0 5.2 0V12A8.8 8.8 0 1 0 17 19.2" />
    </>
  ),
  pinterest: (
    <>
      <circle cx="12" cy="12" r="8.5" />
      <path d="M10.6 20.2l1.9-8M9 11.4c0-2.3 1.6-3.8 3.6-3.8 2.2 0 3.4 1.5 3.4 3.4 0 2.4-1.3 4.2-3 4.2-1 0-1.6-.7-1.4-1.6" />
    </>
  ),
  bluesky: <path d="M12 11.2C10.6 8.4 7 4.8 4.6 4.8 3.4 4.8 3.4 6.6 3.8 9c.5 2.6 2.6 3.5 5 3.1-3 .6-3.5 2.5-1.8 4.3 2.5 2.6 3.8-.4 5-3 1.2 2.6 2.5 5.6 5 3 1.7-1.8 1.2-3.7-1.8-4.3 2.4.4 4.5-.5 5-3.1.4-2.4.4-4.2-.8-4.2-2.4 0-6 3.6-7.4 6.4z" />,
  chat: <path d="M4.5 5.5h15v10h-8l-4.5 3.5v-3.5H4.5z" />,
  music: (
    <>
      <path d="M9 17.5V5.5l10-2v12" />
      <circle cx="6.8" cy="17.5" r="2.3" />
      <circle cx="16.8" cy="15.5" r="2.3" />
    </>
  ),
  doc: <path d="M6 3.5h8l4 4v13H6zM14 3.5v4h4M9 12h6M9 15.5h6" />,
  mail: (
    <>
      <rect x="3.5" y="5.5" width="17" height="13" rx="2.5" />
      <path d="M4 7l8 6 8-6" />
    </>
  ),
  phone: <path d="M6.5 3.5h3l1.5 4-2 1.5a10 10 0 0 0 6 6l1.5-2 4 1.5v3a2 2 0 0 1-2 2A16.5 16.5 0 0 1 4.5 5.5a2 2 0 0 1 2-2z" />,
  // A website (and the fallback for any address without its own icon): a globe.
  link: (
    <>
      <circle cx="12" cy="12" r="8.5" />
      <path d="M3.5 12h17M12 3.5c2.4 2.4 3.5 5.2 3.5 8.5s-1.1 6.1-3.5 8.5c-2.4-2.4-3.5-5.2-3.5-8.5S9.6 5.9 12 3.5z" />
    </>
  ),
};

/** Whether a key has its own drawing; anything else falls back to the globe. */
export const hasIcon = (k: string) => k in D;

export function PlatformIcon({ k, size = 22 }: { k: string; size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
      {D[k] ?? D.link}
    </svg>
  );
}

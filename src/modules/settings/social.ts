/**
 * Social profiles: the studio's public profiles, in the owner's order. Pure (no server imports), so
 * tests and any renderer can use it; getSocialProfiles() in ./queries reads them from Settings.
 */

export type SocialPlatform =
  | "github"
  | "linkedin"
  | "x"
  | "instagram"
  | "facebook"
  | "youtube"
  | "dribbble"
  | "behance"
  | "tiktok"
  | "threads"
  | "medium"
  | "upwork"
  | "fiverr"
  | "website";

export type SocialProfile = {
  label: string;
  href: string;
  /** Icon key, from the link's host. "website" for anything else. */
  platform: SocialPlatform;
};

const HOSTS: [RegExp, SocialPlatform][] = [
  [/(^|\.)github\.com$/, "github"],
  [/(^|\.)linkedin\.com$/, "linkedin"],
  [/(^|\.)(x|twitter)\.com$/, "x"],
  [/(^|\.)instagram\.com$/, "instagram"],
  [/(^|\.)(facebook|fb)\.com$/, "facebook"],
  [/(^|\.)(youtube\.com|youtu\.be)$/, "youtube"],
  [/(^|\.)dribbble\.com$/, "dribbble"],
  [/(^|\.)behance\.net$/, "behance"],
  [/(^|\.)tiktok\.com$/, "tiktok"],
  [/(^|\.)threads\.(net|com)$/, "threads"],
  [/(^|\.)medium\.com$/, "medium"],
  [/(^|\.)upwork\.com$/, "upwork"],
  [/(^|\.)fiverr\.com$/, "fiverr"],
];

/** The platform for a profile link, from its host. */
export function socialPlatform(href: string): SocialPlatform {
  let host = "";
  try {
    host = new URL(href).hostname.toLowerCase();
  } catch {
    return "website";
  }
  return HOSTS.find(([re]) => re.test(host))?.[1] ?? "website";
}

/** A public profile link: https only, a real host, no credentials. Returns the cleaned URL or null. */
export function profileUrl(raw: string): string | null {
  let u: URL;
  try {
    u = new URL(raw.trim());
  } catch {
    return null;
  }
  if (u.protocol !== "https:" || u.username || u.password || !/^[a-z0-9-]+(\.[a-z0-9-]+)+$/i.test(u.hostname)) return null;
  return u.toString();
}

/**
 * The ordered profile list: the Settings links that are valid (https, labelled), duplicates
 * dropped, in the owner's order. With none valid, `fallback` (the studio facts in SITE.socials).
 */
export function socialProfilesFrom(
  links: readonly { label: string; href: string }[] | null | undefined,
  fallback: readonly { label: string; href: string }[],
): SocialProfile[] {
  const clean = (list: readonly { label: string; href: string }[]) => {
    const seen = new Set<string>();
    const out: SocialProfile[] = [];
    for (const l of list) {
      const label = (l.label ?? "").trim();
      const href = profileUrl(l.href ?? "");
      if (!label || !href || seen.has(href)) continue;
      seen.add(href);
      out.push({ label, href, platform: socialPlatform(href) });
    }
    return out;
  };
  const fromSettings = clean(links ?? []);
  return fromSettings.length ? fromSettings : clean(fallback);
}

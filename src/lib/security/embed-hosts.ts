/**
 * Hosts the page builder's Embed block may frame. Shared by the block (URL check) and the
 * public CSP frame-src, so the two can't drift. Pure module.
 */
export const EMBED_HOSTS = [
  "https://www.youtube-nocookie.com",
  "https://player.vimeo.com",
  "https://www.loom.com",
  "https://www.google.com",
  "https://embed.figma.com",
] as const;

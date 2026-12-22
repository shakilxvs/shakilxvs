/** The drawings a page hero can show beside its headline. Pure data (the admin imports it). */
export const HERO_ART = [
  { value: "brief", label: "Brief and reply (a form piped to a chat)" },
  { value: "team", label: "Team (desks joined to one hub)" },
  { value: "build", label: "Build, launch, grow (three rising plates)" },
  { value: "payment", label: "Payment (an invoice, a card and coins)" },
  { value: "none", label: "No drawing" },
] as const;
export type HeroArtKind = (typeof HERO_ART)[number]["value"];

export const isHeroArt = (v: unknown): v is Exclude<HeroArtKind, "none"> =>
  typeof v === "string" && v !== "none" && HERO_ART.some((o) => o.value === v);

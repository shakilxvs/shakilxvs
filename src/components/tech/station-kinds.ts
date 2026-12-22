/** The drawings a process step can show. Pure data (the admin imports it). */
export const STATION_KINDS = [
  { value: "talk", label: "Talk (notes and a chat)" },
  { value: "scope", label: "Scope (wireframes)" },
  { value: "build", label: "Build (code and data)" },
  { value: "grow", label: "Grow (servers and charts)" },
] as const;
export type StationKind = (typeof STATION_KINDS)[number]["value"];

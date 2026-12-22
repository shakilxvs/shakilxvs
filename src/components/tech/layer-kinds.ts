/** The drawings a layer of the hero's exploded view can show. Pure data (the admin imports it). */
export const LAYER_KINDS = [
  { value: "channels", label: "Channels (tiles in a grid)" },
  { value: "apps", label: "Apps (browser and phone)" },
  { value: "api", label: "API (connected nodes)" },
  { value: "services", label: "Services (servers)" },
  { value: "data", label: "Data (databases)" },
] as const;
export type LayerKind = (typeof LAYER_KINDS)[number]["value"];

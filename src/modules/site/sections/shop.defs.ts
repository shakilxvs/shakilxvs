import { defineSection, type SectionDef, type SystemPageSeed } from "./types";

/** Shop landing (/shop). Products and Drops are edited under Shop; this is the page copy around them. */
const PAGES = ["shop"] as const;

export type ShopIntroProps = { title: string; lead: string; ctaLabel: string };

export const shopIntro = defineSection<ShopIntroProps>({
  type: "shop.intro",
  label: "Shop intro",
  description: "The shop's headline and intro line.",
  pages: PAGES,
  fields: [
    { key: "title", label: "Headline", kind: "text", max: 120, required: true },
    { key: "lead", label: "Intro", kind: "textarea", max: 300, rows: 2 },
    { key: "ctaLabel", label: "Button (jumps to the products)", kind: "text", max: 40, hint: "Leave empty to hide the button." },
  ],
  defaults: {
    title: "Things we make, released in small Drops.",
    lead: "Designed in Dhaka. Pay cash when it arrives; digital files come by email.",
    ctaLabel: "Shop everything",
  },
});

export type ShopLatestProps = { readLabel: string };

export const shopLatest = defineSection<ShopLatestProps>({
  type: "shop.latest",
  label: "Latest Drop",
  description: "The newest Drop with the first line of its story. Hidden while there are no Drops.",
  pages: PAGES,
  fields: [
    { key: "readLabel", label: "Link label", kind: "text", max: 60 },
  ],
  defaults: { readLabel: "Read the Drop" },
});

export type ShopGridProps = {
  title: string;
  dropFilterLabel: string;
  typeFilterLabel: string;
  emptyFiltered: string;
  resetLabel: string;
  emptyNone: string;
};

export const shopGrid = defineSection<ShopGridProps>({
  type: "shop.grid",
  label: "All products",
  description: "Every product with the Drop and type filters.",
  pages: PAGES,
  fields: [
    { key: "title", label: "Heading", kind: "text", max: 60 },
    { key: "dropFilterLabel", label: "Drop filter name", kind: "text", max: 60 },
    { key: "typeFilterLabel", label: "Type filter name", kind: "text", max: 60 },
    { key: "emptyFiltered", label: "When no product matches the filters", kind: "text", max: 200 },
    { key: "resetLabel", label: "Button that clears the filters", kind: "text", max: 40 },
    { key: "emptyNone", label: "When there are no products yet", kind: "text", max: 200 },
  ],
  defaults: {
    title: "Everything",
    dropFilterLabel: "Filter by Drop",
    typeFilterLabel: "Filter by type",
    emptyFiltered: "Nothing matches that. Try another Drop or type.",
    resetLabel: "Show everything",
    emptyNone: "The first Drop is on its way.",
  },
});

export const defs: SectionDef[] = [shopIntro, shopLatest, shopGrid] as SectionDef[];

export const pages: SystemPageSeed[] = [
  {
    slug: "shop",
    path: "/shop",
    title: "Shop",
    seo: {
      title: "Shop",
      description: "Goods by shakilxvs, released in small Drops. Tees, shoes and digital files. Cash on delivery in Bangladesh.",
    },
    sections: [{ type: "shop.intro" }, { type: "shop.latest" }, { type: "shop.grid" }],
  },
];

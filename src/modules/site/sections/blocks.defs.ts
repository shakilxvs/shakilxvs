import { EMBED_HOSTS } from "@/lib/security/embed-hosts";
import type { ImageValue, LinkValue } from "../fields";
import { defineSection } from "./types";

/**
 * Library blocks: usable on any page, built-in or custom. The first three (logos, testimonial,
 * cta) also carry built-in pages' copy; with no logos of their own they show the shared
 * collection (Admin → Logos, the testimonials), and nothing when that is empty.
 */

export type LogosProps = { title: string; logos: { name: string; image: ImageValue; href: string }[] };

export const logos = defineSection<LogosProps>({
  type: "logos",
  label: "Logo strip",
  description: "Client logos (“worked with”). With none added here it shows the logos from Admin → Logos.",
  fields: [
    { key: "title", label: "Heading", kind: "text", max: 80, hint: "Empty: the heading set in Settings." },
    {
      key: "logos",
      label: "Logos",
      kind: "list",
      max: 24,
      itemLabel: "Logo",
      fields: [
        { key: "name", label: "Company name", kind: "text", max: 80 },
        { key: "image", label: "Logo", kind: "image" },
        { key: "href", label: "Link (optional)", kind: "url" },
      ],
    },
  ],
  defaults: { title: "", logos: [] },
});

export const TESTIMONIAL_LAYOUTS = [
  { value: "one", label: "One, large" },
  { value: "grid", label: "Several, side by side" },
  { value: "carousel", label: "Carousel, one at a time" },
] as const;

export type TestimonialProps = {
  layout: (typeof TESTIMONIAL_LAYOUTS)[number]["value"];
  pick: "all" | "featured";
  count: number;
  title: string;
  quote: string;
  name: string;
  role: string;
  photo: ImageValue;
  logo: ImageValue;
};

export const testimonial = defineSection<TestimonialProps>({
  type: "testimonial",
  label: "Testimonial",
  description: "Client words from your Testimonials: one large, several side by side, or a carousel. Add, approve and order them under Testimonials.",
  fields: [
    { key: "layout", label: "Show", kind: "select", options: TESTIMONIAL_LAYOUTS },
    {
      key: "pick",
      label: "Which ones",
      kind: "select",
      options: [
        { value: "all", label: "All published, featured first" },
        { value: "featured", label: "Featured only" },
      ],
    },
    { key: "count", label: "How many (several or carousel)", kind: "number", min: 1, max: 12 },
    { key: "title", label: "Heading (several or carousel)", kind: "text", max: 120, hint: "Empty: no heading." },
    {
      key: "quote",
      label: "Or one quote typed here",
      kind: "textarea",
      max: 400,
      rows: 3,
      hint: "Replaces the list with this one quote. Only words a client gave you, with their permission. Leave empty to use Testimonials.",
    },
    { key: "name", label: "Client name (typed quote)", kind: "text", max: 80 },
    { key: "role", label: "Role, company (typed quote)", kind: "text", max: 120 },
    { key: "photo", label: "Photo (typed quote)", kind: "image" },
    { key: "logo", label: "Company logo (typed quote)", kind: "image" },
  ],
  defaults: { layout: "one", pick: "all", count: 3, title: "", quote: "", name: "", role: "", photo: null, logo: null },
});

export type CtaProps = { title: string; lead: string; primary: LinkValue; showEmail: boolean };

export const cta = defineSection<CtaProps>({
  type: "cta",
  label: "Call to action",
  description: "The dark closing panel with a question and two buttons.",
  fields: [
    { key: "title", label: "Heading", kind: "text", max: 80 },
    { key: "lead", label: "Line under it", kind: "textarea", max: 200, rows: 2 },
    { key: "primary", label: "Button", kind: "link" },
    { key: "showEmail", label: "Show the studio email as a second button", kind: "bool" },
  ],
  defaults: {
    title: "Have something to build?",
    lead: "Tell us about it. We reply with clear next steps.",
    primary: { label: "Start a project", href: "/contact" },
    showEmail: true,
  },
});

export type HeroProps = { kicker: string; title: string; lead: string; primary: LinkValue; secondary: LinkValue };

export const hero = defineSection<HeroProps>({
  type: "hero",
  label: "Page heading",
  description: "Kicker, big headline, intro and up to two buttons.",
  fields: [
    { key: "kicker", label: "Kicker (small line above)", kind: "text", max: 60 },
    { key: "title", label: "Headline", kind: "text", max: 120, required: true },
    { key: "lead", label: "Intro", kind: "textarea", max: 400, rows: 3 },
    { key: "primary", label: "Main button", kind: "link" },
    { key: "secondary", label: "Second button", kind: "link" },
  ],
  defaults: { kicker: "", title: "A new page", lead: "", primary: { label: "", href: "" }, secondary: { label: "", href: "" } },
});

export type RichTextProps = { title: string; body: string; width: string };

export const richText = defineSection<RichTextProps>({
  type: "rich_text",
  label: "Rich text",
  description: "Headings, paragraphs, lists, quotes and links.",
  fields: [
    { key: "title", label: "Heading (optional)", kind: "text", max: 120 },
    { key: "body", label: "Text", kind: "markdown" },
    {
      key: "width",
      label: "Width",
      kind: "select",
      options: [
        { value: "narrow", label: "Reading width" },
        { value: "wide", label: "Full width" },
      ],
    },
  ],
  defaults: { title: "", body: "Write something here.", width: "narrow" },
});

export type ImageTextProps = { title: string; body: string; image: ImageValue; side: string; action: LinkValue };

export const imageText = defineSection<ImageTextProps>({
  type: "image_text",
  label: "Image and text",
  description: "An image beside a heading, text and a button.",
  fields: [
    { key: "title", label: "Heading", kind: "text", max: 120 },
    { key: "body", label: "Text", kind: "markdown", max: 6000 },
    { key: "image", label: "Image", kind: "image" },
    {
      key: "side",
      label: "Image side",
      kind: "select",
      options: [
        { value: "left", label: "Left" },
        { value: "right", label: "Right" },
      ],
    },
    { key: "action", label: "Button", kind: "link" },
  ],
  defaults: { title: "Heading", body: "", image: null, side: "left", action: { label: "", href: "" } },
});

export type GalleryProps = { title: string; images: { image: ImageValue; caption: string }[]; columns: number };

export const gallery = defineSection<GalleryProps>({
  type: "gallery",
  label: "Gallery",
  description: "A grid of images with optional captions.",
  fields: [
    { key: "title", label: "Heading (optional)", kind: "text", max: 120 },
    {
      key: "images",
      label: "Images",
      kind: "list",
      max: 24,
      itemLabel: "Image",
      fields: [
        { key: "image", label: "Image", kind: "image" },
        { key: "caption", label: "Caption", kind: "text", max: 160 },
      ],
    },
    { key: "columns", label: "Columns", kind: "number", min: 2, max: 4 },
  ],
  defaults: { title: "", images: [], columns: 3 },
});

export type FaqProps = { title: string; items: { q: string; a: string }[] };

export const faq = defineSection<FaqProps>({
  type: "faq",
  label: "FAQ",
  description: "Questions that open to show the answer.",
  fields: [
    { key: "title", label: "Heading", kind: "text", max: 120 },
    {
      key: "items",
      label: "Questions",
      kind: "list",
      max: 30,
      itemLabel: "Question",
      fields: [
        { key: "q", label: "Question", kind: "text", max: 200 },
        { key: "a", label: "Answer", kind: "markdown", max: 4000 },
      ],
    },
  ],
  defaults: { title: "Questions", items: [] },
});

export type StatsProps = { title: string; items: { value: string; label: string }[] };

export const stats = defineSection<StatsProps>({
  type: "stats",
  label: "Stats",
  description: "Big numbers with a short label. Use real, checkable figures only.",
  fields: [
    { key: "title", label: "Heading (optional)", kind: "text", max: 120 },
    {
      key: "items",
      label: "Figures",
      kind: "list",
      max: 6,
      itemLabel: "Figure",
      fields: [
        { key: "value", label: "Figure", kind: "text", max: 20 },
        { key: "label", label: "Label", kind: "text", max: 80 },
      ],
    },
  ],
  defaults: { title: "", items: [] },
});

export type TestimonialsProps = { title: string; items: { quote: string; name: string; role: string; photo: ImageValue }[] };

export const testimonials = defineSection<TestimonialsProps>({
  type: "testimonials",
  label: "Testimonials grid",
  description: "Several short client quotes. Left empty, it shows every published testimonial from Admin → Testimonials. Use only with written permission.",
  fields: [
    { key: "title", label: "Heading", kind: "text", max: 120 },
    {
      key: "items",
      label: "Quotes",
      kind: "list",
      max: 12,
      itemLabel: "Quote",
      fields: [
        { key: "quote", label: "Quote", kind: "textarea", max: 400, rows: 3 },
        { key: "name", label: "Name", kind: "text", max: 80 },
        { key: "role", label: "Role, company", kind: "text", max: 120 },
        { key: "photo", label: "Photo", kind: "image" },
      ],
    },
  ],
  defaults: { title: "What clients say", items: [] },
});

export { EMBED_HOSTS };

export type EmbedProps = { title: string; url: string; ratio: string };

export const embed = defineSection<EmbedProps>({
  type: "embed",
  label: "Embed",
  description: "A YouTube, Vimeo, Loom, Google Maps or Figma embed.",
  fields: [
    { key: "title", label: "Title (for screen readers)", kind: "text", max: 120 },
    {
      key: "url",
      label: "Embed link",
      kind: "url",
      hint: "YouTube or Vimeo watch links are converted. Other links must start with an allowed embed host.",
    },
    {
      key: "ratio",
      label: "Shape",
      kind: "select",
      options: [
        { value: "16/9", label: "Wide (16:9)" },
        { value: "4/3", label: "Classic (4:3)" },
        { value: "1/1", label: "Square" },
      ],
    },
  ],
  defaults: { title: "Embedded video", url: "", ratio: "16/9" },
});

export type SpacerProps = { size: string };

export const spacer = defineSection<SpacerProps>({
  type: "spacer",
  label: "Spacer",
  description: "Empty space between sections.",
  fields: [
    {
      key: "size",
      label: "Size",
      kind: "select",
      options: [
        { value: "s", label: "Small" },
        { value: "m", label: "Medium" },
        { value: "l", label: "Large" },
      ],
    },
  ],
  defaults: { size: "m" },
});

export const blockDefs = [hero, richText, imageText, gallery, cta, faq, stats, logos, testimonial, testimonials, embed, spacer];

/**
 * Turns a pasted link into an embeddable one, or null when the host is not allowed.
 * YouTube/Vimeo watch links become their privacy-friendly player URLs.
 */
export function toEmbedUrl(raw: string): string | null {
  let u: URL;
  try {
    u = new URL(raw.trim());
  } catch {
    return null;
  }
  if (u.protocol !== "https:") return null;
  const host = u.hostname.replace(/^www\./, "");
  if (host === "youtube.com" || host === "m.youtube.com") {
    const id = u.searchParams.get("v") ?? (u.pathname.startsWith("/embed/") ? u.pathname.split("/")[2] : null);
    return id && /^[\w-]{6,20}$/.test(id) ? `https://www.youtube-nocookie.com/embed/${id}` : null;
  }
  if (host === "youtu.be") {
    const id = u.pathname.slice(1);
    return /^[\w-]{6,20}$/.test(id) ? `https://www.youtube-nocookie.com/embed/${id}` : null;
  }
  if (host === "vimeo.com") {
    const id = u.pathname.split("/")[1];
    return id && /^\d+$/.test(id) ? `https://player.vimeo.com/video/${id}` : null;
  }
  if (host === "loom.com" && u.pathname.startsWith("/share/")) return `https://www.loom.com/embed/${u.pathname.split("/")[2]}`;
  const origin = `${u.protocol}//${u.hostname}`;
  if (!EMBED_HOSTS.includes(origin as (typeof EMBED_HOSTS)[number])) return null;
  if (origin === "https://www.google.com" && !u.pathname.startsWith("/maps/embed")) return null;
  return u.toString();
}

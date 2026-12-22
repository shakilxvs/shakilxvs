import { Extension, type AnyExtension } from "@tiptap/react";
import Image from "@tiptap/extension-image";
import { Table, TableCell, TableHeader, TableRow } from "@tiptap/extension-table";
import TextAlign from "@tiptap/extension-text-align";
import { TextStyle } from "@tiptap/extension-text-style";
import { CharacterCount, Placeholder } from "@tiptap/extensions";
import StarterKit from "@tiptap/starter-kit";
import cloudinaryLoader from "@/lib/cloudinary-loader";
import { HEADING_LEVELS, isPaletteColor, richHref, richImageSrc } from "@/lib/rich-text";
import { SlashCommand, type SlashRenderer } from "./slash";

/**
 * The editor's schema: exactly the nodes, marks and attributes the stored document may hold
 * (src/lib/rich-text/schema.ts). Whatever the editor cannot represent is dropped on paste; the
 * server sanitizes again on save.
 */

/** Text colour from the theme palette only, stored as a token name (never a raw colour). */
const PaletteColor = Extension.create({
  name: "paletteColor",
  addGlobalAttributes() {
    return [
      {
        types: ["textStyle"],
        attributes: {
          color: {
            default: null,
            parseHTML: (el) => {
              const c = el.getAttribute("data-color");
              return isPaletteColor(c) ? c : null;
            },
            renderHTML: (attrs) => (isPaletteColor(attrs.color) ? { "data-color": attrs.color, style: `color: var(--${attrs.color})` } : {}),
          },
        },
      },
    ];
  },
});

/** Pictures from this site's Cloudinary account only; shown resized, stored at their canonical URL. */
const CloudImage = Image.extend({
  addAttributes() {
    return {
      src: { default: null },
      alt: { default: "" },
      width: { default: null },
      height: { default: null },
    };
  },
  parseHTML() {
    return [
      {
        tag: "img[src]",
        getAttrs: (el) => {
          const src = richImageSrc(el.getAttribute("src"));
          if (!src) return false;
          const num = (n: string | null) => (n && /^\d+$/.test(n) ? Number(n) : null);
          return { src, alt: el.getAttribute("alt") ?? "", width: num(el.getAttribute("width")), height: num(el.getAttribute("height")) };
        },
      },
    ];
  },
  renderHTML({ node }) {
    const { src, alt, width, height } = node.attrs as { src: string; alt: string; width: number | null; height: number | null };
    return [
      "img",
      {
        src: src ? cloudinaryLoader({ src, width: 1200 }) : "",
        alt: alt ?? "",
        ...(width && height ? { width, height } : {}),
        draggable: "true",
      },
    ];
  },
});

export function buildExtensions({ placeholder, limit, slash }: { placeholder: string; limit: number; slash: SlashRenderer }): AnyExtension[] {
  return [
    StarterKit.configure({
      heading: { levels: [...HEADING_LEVELS] },
      codeBlock: false,
      dropcursor: { color: "var(--accent)", width: 2 },
      link: {
        openOnClick: false,
        autolink: true,
        linkOnPaste: true,
        defaultProtocol: "https",
        isAllowedUri: (url) => richHref(url) !== null,
        HTMLAttributes: { rel: "noopener noreferrer", target: null },
      },
    }),
    TextStyle,
    PaletteColor,
    TextAlign.configure({ types: ["heading", "paragraph"], alignments: ["left", "center", "right"] }),
    CloudImage,
    Table.configure({ resizable: false, HTMLAttributes: { class: "rt-table" } }),
    TableRow,
    TableHeader,
    TableCell,
    Placeholder.configure({ placeholder, includeChildren: false }),
    CharacterCount.configure({ limit }),
    SlashCommand.configure({ renderer: slash }),
  ];
}

"use client";

import { PluginKey } from "@tiptap/pm/state";
import { Extension, type Editor, type Range } from "@tiptap/react";
import Suggestion, { type SuggestionProps } from "@tiptap/suggestion";
import { useEffect, useId } from "react";
import { createPortal } from "react-dom";
import { Icon, type IconName } from "./icons";

/**
 * Slash commands: "/" at the start of an empty paragraph opens a filterable block menu. Focus
 * stays in the text (a combobox-style listbox: the editor points at the active option with
 * aria-activedescendant), so typing filters and arrows, Enter and Escape work as expected.
 */

export type SlashItem = {
  id: string;
  label: string;
  hint: string;
  icon: IconName;
  keywords: string;
  run: (editor: Editor, range: Range) => void;
  /** Hidden where it cannot apply (no table inside a table). */
  hidden?: (editor: Editor) => boolean;
};

export function slashItems(openImage: () => void): SlashItem[] {
  return [
    { id: "h2", label: "Heading 2", hint: "Section title", icon: "h2", keywords: "heading title h2 large", run: (e, r) => e.chain().focus().deleteRange(r).setNode("heading", { level: 2 }).run() },
    { id: "h3", label: "Heading 3", hint: "Subsection", icon: "h3", keywords: "heading subtitle h3 medium", run: (e, r) => e.chain().focus().deleteRange(r).setNode("heading", { level: 3 }).run() },
    { id: "ul", label: "Bulleted list", hint: "Simple list", icon: "bullet", keywords: "bullet unordered list ul", run: (e, r) => e.chain().focus().deleteRange(r).toggleBulletList().run() },
    { id: "ol", label: "Numbered list", hint: "Steps in order", icon: "ordered", keywords: "numbered ordered list ol steps", run: (e, r) => e.chain().focus().deleteRange(r).toggleOrderedList().run() },
    { id: "quote", label: "Quote", hint: "Pull out a line", icon: "quote", keywords: "quote blockquote citation", run: (e, r) => e.chain().focus().deleteRange(r).toggleBlockquote().run() },
    { id: "hr", label: "Divider", hint: "Line between sections", icon: "divider", keywords: "divider rule line separator hr", run: (e, r) => e.chain().focus().deleteRange(r).setHorizontalRule().run() },
    {
      id: "table",
      label: "Table",
      hint: "3 × 3 with a header row",
      icon: "table",
      keywords: "table grid rows columns",
      run: (e, r) => e.chain().focus().deleteRange(r).insertTable({ rows: 3, cols: 3, withHeaderRow: true }).run(),
      hidden: (e) => e.isActive("table"),
    },
    {
      id: "image",
      label: "Image",
      hint: "From the media library",
      icon: "image",
      keywords: "image picture photo media",
      run: (e, r) => {
        e.chain().focus().deleteRange(r).run();
        openImage();
      },
    },
  ];
}

export function filterSlash(items: readonly SlashItem[], query: string, editor: Editor): SlashItem[] {
  const q = query.trim().toLowerCase();
  return items.filter((i) => !i.hidden?.(editor) && (!q || i.label.toLowerCase().includes(q) || i.keywords.includes(q)));
}

/** Bridge from the ProseMirror plugin to React state (owned by the editor component). */
export type SlashRenderer = {
  items: (query: string, editor: Editor) => SlashItem[];
  open: (host: HTMLElement, props: SuggestionProps<SlashItem, SlashItem>) => void;
  update: (props: SuggestionProps<SlashItem, SlashItem>) => void;
  close: () => void;
  keyDown: (event: KeyboardEvent) => boolean;
};

export const SlashCommand = Extension.create<{ renderer: SlashRenderer | null }>({
  name: "slashCommand",
  addOptions() {
    return { renderer: null };
  },
  addProseMirrorPlugins() {
    const renderer = this.options.renderer;
    if (!renderer) return [];
    return [
      Suggestion<SlashItem, SlashItem>({
        editor: this.editor,
        pluginKey: new PluginKey("slashCommand"),
        char: "/",
        startOfLine: true,
        // Only in an otherwise empty paragraph: "/" mid-sentence stays a slash.
        allow: ({ state, range }) => {
          const $from = state.doc.resolve(range.from);
          return $from.parent.type.name === "paragraph" && $from.parent.textContent === state.doc.textBetween(range.from, range.to);
        },
        items: ({ query, editor }) => renderer.items(query, editor),
        command: ({ editor, range, props }) => props.run(editor, range),
        render: () => {
          let unmount: (() => void) | null = null;
          return {
            onStart: (props) => {
              const host = document.createElement("div");
              host.className = "rt-slash-host";
              unmount = props.mount(host);
              renderer.open(host, props);
            },
            onUpdate: (props) => renderer.update(props),
            onExit: () => {
              unmount?.();
              unmount = null;
              renderer.close();
            },
            onKeyDown: ({ event }) => renderer.keyDown(event),
          };
        },
      }),
    ];
  },
});

export type SlashMenuState = { host: HTMLElement; items: SlashItem[]; index: number; choose: (item: SlashItem) => void };

/** The menu itself, rendered into the plugin's positioned host. */
export function SlashMenu({ state, editor, onHover }: { state: SlashMenuState; editor: Editor; onHover: (index: number) => void }) {
  const id = useId();
  const listId = `${id}-list`;
  const active = state.items[state.index];
  const activeId = active ? `${id}-${active.id}` : null;

  // The text keeps focus; it names the list and the active option for screen readers.
  useEffect(() => {
    const dom = editor.view.dom;
    if (activeId) {
      dom.setAttribute("aria-controls", listId);
      dom.setAttribute("aria-activedescendant", activeId);
      dom.setAttribute("aria-autocomplete", "list");
    } else {
      dom.removeAttribute("aria-activedescendant");
    }
    return () => {
      dom.removeAttribute("aria-controls");
      dom.removeAttribute("aria-activedescendant");
      dom.removeAttribute("aria-autocomplete");
    };
  }, [editor, listId, activeId]);

  useEffect(() => {
    if (activeId) document.getElementById(activeId)?.scrollIntoView({ block: "nearest" });
  }, [activeId]);

  return createPortal(
    <div className="rt-pop rt-slash">
      {state.items.length ? (
        <div id={listId} role="listbox" aria-label="Insert a block" className="rt-slash-list">
          {state.items.map((item, i) => (
            <div
              key={item.id}
              id={`${id}-${item.id}`}
              role="option"
              aria-selected={i === state.index}
              className="rt-slash-item"
              onMouseDown={(e) => e.preventDefault()}
              onMouseEnter={() => onHover(i)}
              onClick={() => state.choose(item)}
            >
              <span className="rt-slash-ic">
                <Icon name={item.icon} />
              </span>
              <span className="rt-slash-tx">
                <span className="rt-slash-label">{item.label}</span>
                <span className="rt-slash-hint">{item.hint}</span>
              </span>
            </div>
          ))}
        </div>
      ) : (
        <p className="rt-slash-empty">No blocks match.</p>
      )}
    </div>,
    state.host,
  );
}

"use client";

import { EditorContent, Extension, useEditor, useEditorState } from "@tiptap/react";
import { useEffect, useRef, useState } from "react";
import { MediaPicker } from "@/components/admin/media-picker";
import { richImageSrc, toDoc } from "@/lib/rich-text";
import type { MediaItem } from "@/modules/media/actions";
import { buildExtensions } from "./extensions";
import { cleanPastedHtml } from "./paste";
import { filterSlash, SlashMenu, slashItems, type SlashMenuState, type SlashRenderer } from "./slash";
import { Toolbar } from "./toolbar";

/** The slash menu's state lives here; the plugin drives it, React renders it. */
function createSlash(show: (state: SlashMenuState | null) => void, openImage: () => void) {
  const items = slashItems(openImage);
  let cur: SlashMenuState | null = null;
  const set = (next: SlashMenuState | null) => {
    cur = next;
    show(next);
  };
  const renderer: SlashRenderer = {
    items: (query, editor) => filterSlash(items, query, editor),
    open: (host, props) => set({ host, items: props.items, index: 0, choose: props.command }),
    update: (props) => {
      if (cur) set({ ...cur, items: props.items, index: 0, choose: props.command });
    },
    close: () => set(null),
    keyDown: (event) => {
      const n = cur?.items.length ?? 0;
      if (!cur || !n) return false;
      if (event.key === "ArrowDown" || event.key === "ArrowUp") {
        set({ ...cur, index: (cur.index + (event.key === "ArrowDown" ? 1 : -1) + n) % n });
        return true;
      }
      if (event.key === "Enter" || event.key === "Tab") {
        cur.choose(cur.items[cur.index]);
        return true;
      }
      return false;
    },
  };
  return {
    renderer,
    hover: (index: number) => {
      if (cur && cur.index !== index) set({ ...cur, index });
    },
  };
}

export type RichTextEditorProps = {
  /** The stored value: document JSON or legacy markdown (converted on open, nothing lost). */
  initialValue: string;
  /** Called with the value to submit: document JSON, or "" when empty. */
  onChange: (value: string) => void;
  labelId: string;
  describedBy?: string;
  invalid?: boolean;
  maxLength: number;
  placeholder: string;
  /** Gives the field a way to focus the text (its label is clicked). */
  onReady?: (focus: () => void) => void;
};

/**
 * The WYSIWYG editor (Tiptap): toolbar, slash menu, link box, media-library pictures, tables,
 * theme colours and a character count. Loaded lazily by MarkdownField. Its document only ever
 * holds what the public renderer and the server sanitizer accept.
 */
export default function RichTextEditor({ initialValue, onChange, labelId, describedBy, invalid, maxLength, placeholder, onReady }: RichTextEditorProps) {
  // The editor needs at least one block to put the cursor in; an empty value opens as one paragraph.
  const [content] = useState(() => {
    const doc = toDoc(initialValue);
    return doc.content.length ? doc : { type: "doc", content: [{ type: "paragraph" }] };
  });
  const [picking, setPicking] = useState(false);
  const [linkOpen, setLinkOpen] = useState(false);
  const [notice, setNotice] = useState("");
  const [slash, setSlash] = useState<SlashMenuState | null>(null);
  const changeRef = useRef(onChange);

  useEffect(() => {
    changeRef.current = onChange;
  }, [onChange]);

  // One slash-menu bridge for the editor's lifetime: it hands the plugin's state to React.
  const [slashCtl] = useState(() => createSlash(setSlash, () => setPicking(true)));

  const editor = useEditor({
    extensions: [
      ...buildExtensions({ placeholder, limit: maxLength, slash: slashCtl.renderer }),
      Extension.create({
        name: "linkShortcut",
        addKeyboardShortcuts: () => ({
          "Mod-k": () => {
            setLinkOpen(true);
            return true;
          },
        }),
      }),
    ],
    content,
    injectCSS: false,
    immediatelyRender: true,
    shouldRerenderOnTransaction: false,
    editorProps: {
      attributes: { "aria-multiline": "true", "aria-labelledby": labelId, class: "rt-content", spellcheck: "true" },
      transformPastedHTML: cleanPastedHtml,
    },
    onUpdate: ({ editor: e }) => changeRef.current(e.isEmpty ? "" : JSON.stringify(e.getJSON())),
  });

  // These run after EditorContent (a child) has attached the view in its own effect, so the DOM
  // is there. Not onCreate: with immediatelyRender that fires during render, before mounting.
  // Description and error state change with the form; set them on the text itself.
  useEffect(() => {
    if (editor.isDestroyed) return;
    const dom = editor.view.dom;
    if (describedBy) dom.setAttribute("aria-describedby", describedBy);
    else dom.removeAttribute("aria-describedby");
    if (invalid) dom.setAttribute("aria-invalid", "true");
    else dom.removeAttribute("aria-invalid");
  }, [editor, describedBy, invalid]);

  useEffect(() => {
    onReady?.(() => editor.commands.focus());
  }, [editor, onReady]);

  // The toolbar's first read ran during render, before the view was attached, when every can()
  // check answers false: it looked disabled until the first click. One empty transaction now
  // makes it read the real state. It changes nothing and stays out of the undo history.
  useEffect(() => {
    if (!editor.isDestroyed) editor.view.dispatch(editor.state.tr.setMeta("addToHistory", false));
  }, [editor]);

  // Counted from the document itself, the way CharacterCount's limit counts it. Its storage helper
  // still answers 0 on the first render, so a filled editor showed "0 / 40,000" until a keystroke.
  const chars = useEditorState({
    editor,
    selector: ({ editor: e }) => (e.isDestroyed ? 0 : e.state.doc.textBetween(0, e.state.doc.content.size, undefined, " ").length),
  });

  const pick = (item: MediaItem) => {
    setPicking(false);
    const src = richImageSrc(item.url) ?? richImageSrc(item.path);
    if (!src) {
      setNotice("That file is not in this site's media library, so it can't go in the text.");
      return;
    }
    setNotice("");
    editor
      .chain()
      .focus()
      .setImage({ src, alt: item.alt ?? "", ...(item.width && item.height ? { width: item.width, height: item.height } : {}) })
      .run();
  };

  const near = chars > maxLength * 0.9;

  return (
    <div className="rt" data-invalid={invalid || undefined}>
      <Toolbar editor={editor} onImage={() => setPicking(true)} linkOpen={linkOpen} setLinkOpen={setLinkOpen} />
      <EditorContent editor={editor} className="rt-body" />
      <div className="rt-foot">
        <span className="rt-foot-tip">
          Type <kbd>/</kbd> on an empty line for headings, lists, tables and images.
        </span>
        <span className={`rt-count${near ? " rt-count-near" : ""}`}>
          {chars.toLocaleString()} / {maxLength.toLocaleString()}
        </span>
      </div>
      <p className="rt-notice" role="status">
        {notice}
      </p>
      {slash ? (
        <SlashMenu
          state={slash}
          editor={editor}
          onHover={slashCtl.hover}
        />
      ) : null}
      <MediaPicker open={picking} onClose={() => setPicking(false)} onPick={pick} kind="image" />
    </div>
  );
}

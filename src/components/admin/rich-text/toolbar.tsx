"use client";

import { useEditorState, type Editor } from "@tiptap/react";
import { useEffect, useId, useLayoutEffect, useRef, useState, type KeyboardEvent as ReactKeyboardEvent, type ReactNode } from "react";
import { linkFromInput, PALETTE, type PaletteColor } from "@/lib/rich-text";
import { Icon, type IconName } from "./icons";

const MOD = typeof navigator !== "undefined" && /Mac|iP(hone|ad|od)/.test(navigator.platform) ? "⌘" : "Ctrl+";
const SHIFT = MOD === "⌘" ? "⇧" : "Shift+";

const COLOR_LABEL: Record<PaletteColor, string> = {
  ink: "Ink",
  ink2: "Soft ink",
  accent: "Accent",
  ok: "Green",
  warn: "Amber",
  danger: "Red",
};

type Block = "p" | "h2" | "h3" | "h4";
const BLOCKS: { id: Block; label: string; icon: IconName; key: string }[] = [
  { id: "p", label: "Paragraph", icon: "text", key: `${MOD}${MOD === "⌘" ? "⌥" : "Alt+"}0` },
  { id: "h2", label: "Heading 2", icon: "h2", key: `${MOD}${MOD === "⌘" ? "⌥" : "Alt+"}2` },
  { id: "h3", label: "Heading 3", icon: "h3", key: `${MOD}${MOD === "⌘" ? "⌥" : "Alt+"}3` },
  { id: "h4", label: "Heading 4", icon: "h4", key: `${MOD}${MOD === "⌘" ? "⌥" : "Alt+"}4` },
];

type Align = "left" | "center" | "right";
const ALIGNS: { id: Align; label: string; icon: IconName }[] = [
  { id: "left", label: "Align left", icon: "alignLeft" },
  { id: "center", label: "Align centre", icon: "alignCenter" },
  { id: "right", label: "Align right", icon: "alignRight" },
];

function useToolbarState(editor: Editor) {
  return useEditorState({
    editor,
    selector: ({ editor: e }) => {
      const level = e.isActive("heading") ? (e.getAttributes("heading").level as number) : 0;
      return {
        block: (level ? `h${level}` : "p") as Block,
        canBlock: e.can().setNode("heading", { level: 2 }) || e.isActive("heading"),
        bold: e.isActive("bold"),
        italic: e.isActive("italic"),
        underline: e.isActive("underline"),
        strike: e.isActive("strike"),
        code: e.isActive("code"),
        canMark: e.can().toggleBold(),
        link: e.isActive("link"),
        href: (e.getAttributes("link").href as string | undefined) ?? "",
        bullet: e.isActive("bulletList"),
        ordered: e.isActive("orderedList"),
        quote: e.isActive("blockquote"),
        align: (e.isActive({ textAlign: "center" }) ? "center" : e.isActive({ textAlign: "right" }) ? "right" : "left") as Align,
        canAlign: e.can().setTextAlign("center"),
        color: (e.getAttributes("textStyle").color as PaletteColor | undefined) ?? null,
        table: e.isActive("table"),
        image: e.isActive("image"),
        alt: (e.getAttributes("image").alt as string | undefined) ?? "",
        undo: e.can().undo(),
        redo: e.can().redo(),
      };
    },
  });
}

export type ToolbarState = ReturnType<typeof useToolbarState>;

/** One toolbar control. Disabled controls stay focusable (aria-disabled) so arrow keys never skip. */
function Btn({
  icon,
  label,
  tip,
  pressed,
  disabled,
  onRun,
  children,
  ...rest
}: {
  icon?: IconName;
  label: string;
  tip?: string;
  pressed?: boolean;
  disabled?: boolean;
  onRun: () => void;
  children?: ReactNode;
} & Record<`aria-${string}` | `data-${string}`, string | boolean | undefined>) {
  return (
    <button
      type="button"
      className="rt-btn"
      data-rt-item=""
      data-tip={tip ?? label}
      aria-label={label}
      aria-pressed={pressed}
      aria-disabled={disabled || undefined}
      // Keep the text selection: a mouse press must not move focus out of the editor.
      onMouseDown={(e) => e.preventDefault()}
      onClick={() => {
        if (!disabled) onRun();
      }}
      {...rest}
    >
      {icon ? <Icon name={icon} /> : null}
      {children}
    </button>
  );
}

type MenuItem = { id: string; label: string; icon?: IconName; swatch?: string; checked?: boolean; disabled?: boolean; run: () => void };

/** A toolbar button opening a menu (APG menu button): arrows, Home/End, Escape, type-ahead free. */
function MenuBtn({ label, tip, icon, items, disabled, radio = true, children }: { label: string; tip?: string; icon?: IconName; items: MenuItem[]; disabled?: boolean; radio?: boolean; children?: ReactNode }) {
  const [open, setOpen] = useState(false);
  const btn = useRef<HTMLButtonElement>(null);
  const menu = useRef<HTMLDivElement>(null);
  const id = useId();

  useEffect(() => {
    if (!open) return;
    const list = menu.current?.querySelectorAll<HTMLElement>("[role^=menuitem]");
    const checked = menu.current?.querySelector<HTMLElement>("[aria-checked=true]");
    (checked ?? list?.[0])?.focus();
    const away = (e: PointerEvent) => {
      if (!menu.current?.contains(e.target as Node) && !btn.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("pointerdown", away, true);
    return () => document.removeEventListener("pointerdown", away, true);
  }, [open]);

  const close = (refocus: boolean) => {
    setOpen(false);
    if (refocus) btn.current?.focus();
  };

  const onMenuKey = (e: ReactKeyboardEvent) => {
    const list = Array.from(menu.current?.querySelectorAll<HTMLElement>("[role^=menuitem]") ?? []);
    const at = list.indexOf(document.activeElement as HTMLElement);
    const move = (i: number) => list[(i + list.length) % list.length]?.focus();
    if (e.key === "ArrowDown") move(at + 1);
    else if (e.key === "ArrowUp") move(at - 1);
    else if (e.key === "Home") move(0);
    else if (e.key === "End") move(list.length - 1);
    else if (e.key === "Escape") close(true);
    else if (e.key === "Tab") close(false);
    else return;
    if (e.key !== "Tab") e.preventDefault();
  };

  return (
    <span className="rt-menu-wrap">
      <button
        ref={btn}
        type="button"
        className="rt-btn rt-btn-menu"
        data-rt-item=""
        data-tip={tip ?? label}
        aria-label={label}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={open ? id : undefined}
        aria-disabled={disabled || undefined}
        onMouseDown={(e) => e.preventDefault()}
        onClick={() => {
          if (!disabled) setOpen((o) => !o);
        }}
        onKeyDown={(e) => {
          if (!disabled && (e.key === "ArrowDown" || e.key === "ArrowUp")) {
            e.preventDefault();
            setOpen(true);
          }
        }}
      >
        {icon ? <Icon name={icon} /> : null}
        {children}
        <span className="rt-chev">
          <Icon name="chevron" size={14} />
        </span>
      </button>
      {open ? (
        <div ref={menu} id={id} role="menu" aria-label={label} className="rt-pop rt-menu" onKeyDown={onMenuKey}>
          {items.map((it) => (
            <button
              key={it.id}
              type="button"
              role={radio ? "menuitemradio" : "menuitem"}
              aria-checked={radio ? Boolean(it.checked) : undefined}
              aria-disabled={it.disabled || undefined}
              tabIndex={-1}
              className="rt-menu-item"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => {
                if (it.disabled) return;
                close(false);
                it.run();
              }}
            >
              {it.swatch ? <span className="rt-swatch" style={{ background: it.swatch }} aria-hidden="true" /> : it.icon ? <Icon name={it.icon} /> : null}
              <span>{it.label}</span>
              {radio && it.checked ? (
                <span className="rt-menu-check">
                  <Icon name="check" size={16} />
                </span>
              ) : null}
            </button>
          ))}
        </div>
      ) : null}
    </span>
  );
}

/** Add, edit or remove a link on the selection. Only https/http, mailto and site paths. */
export function LinkPanel({ editor, href, onClose }: { editor: Editor; href: string; onClose: () => void }) {
  const [value, setValue] = useState(href);
  const [error, setError] = useState("");
  const input = useRef<HTMLInputElement>(null);
  const id = useId();

  const panel = useRef<HTMLDivElement>(null);
  const closeRef = useRef(onClose);

  useEffect(() => {
    closeRef.current = onClose;
  });

  useEffect(() => {
    input.current?.focus();
    input.current?.select();
    const away = (e: PointerEvent) => {
      const t = e.target as Element | null;
      if (!panel.current?.contains(t) && !t?.closest?.("[data-rt-link-btn]")) closeRef.current();
    };
    document.addEventListener("pointerdown", away, true);
    return () => document.removeEventListener("pointerdown", away, true);
  }, []);

  const apply = () => {
    if (!value.trim()) {
      editor.chain().focus().extendMarkRange("link").unsetLink().run();
      onClose();
      return;
    }
    const link = linkFromInput(value);
    if (!link) {
      setError("Use a https:// address, an email, or a path on this site like /work.");
      input.current?.focus();
      return;
    }
    const { empty } = editor.state.selection;
    if (empty && !editor.isActive("link")) {
      editor.chain().focus().insertContent({ type: "text", text: value.trim(), marks: [{ type: "link", attrs: { href: link } }] }).run();
    } else {
      editor.chain().focus().extendMarkRange("link").setLink({ href: link }).run();
    }
    onClose();
  };

  return (
    <div
      ref={panel}
      className="rt-pop rt-link"
      role="dialog"
      aria-label={href ? "Edit link" : "Add link"}
      onKeyDown={(e) => {
        if (e.key === "Escape") {
          e.preventDefault();
          e.stopPropagation();
          onClose();
          editor.commands.focus();
        }
      }}
    >
      <label htmlFor={`${id}-url`} className="rt-link-label">
        Link address
      </label>
      <div className="rt-link-row">
        <input
          ref={input}
          id={`${id}-url`}
          className="rt-input"
          type="text"
          inputMode="url"
          autoComplete="off"
          spellCheck={false}
          placeholder="https://… or /page"
          value={value}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? `${id}-err` : undefined}
          onChange={(e) => {
            setValue(e.target.value);
            setError("");
          }}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              // Inside the page form: Enter applies the link instead of saving the page.
              e.preventDefault();
              apply();
            }
          }}
        />
        <button type="button" className="rt-act rt-act-primary" onClick={apply}>
          Apply
        </button>
      </div>
      {error ? (
        <p id={`${id}-err`} className="rt-link-err">
          {error}
        </p>
      ) : null}
      {href ? (
        <div className="rt-link-row rt-link-foot">
          <a className="rt-link-open" href={href} target="_blank" rel="noopener noreferrer">
            Open link
          </a>
          <button
            type="button"
            className="rt-act"
            onClick={() => {
              editor.chain().focus().extendMarkRange("link").unsetLink().run();
              onClose();
            }}
          >
            <Icon name="unlink" size={16} /> Remove link
          </button>
        </div>
      ) : null}
    </div>
  );
}

/** Roving focus: the toolbar is one tab stop; arrow keys move between its controls. */
function useRoving(ref: React.RefObject<HTMLDivElement | null>) {
  const [active, setActive] = useState(0);
  useLayoutEffect(() => {
    const items = Array.from(ref.current?.querySelectorAll<HTMLElement>("[data-rt-item]") ?? []);
    const at = Math.min(active, items.length - 1);
    items.forEach((el, i) => (el.tabIndex = i === at ? 0 : -1));
  });
  const onKeyDown = (e: ReactKeyboardEvent) => {
    if (!["ArrowLeft", "ArrowRight", "Home", "End"].includes(e.key)) return;
    const items = Array.from(ref.current?.querySelectorAll<HTMLElement>("[data-rt-item]") ?? []);
    const at = items.indexOf(document.activeElement as HTMLElement);
    if (at < 0) return;
    e.preventDefault();
    const next = e.key === "Home" ? 0 : e.key === "End" ? items.length - 1 : (at + (e.key === "ArrowRight" ? 1 : -1) + items.length) % items.length;
    items[next]?.focus();
    setActive(next);
  };
  const onFocus = (e: React.FocusEvent) => {
    const items = Array.from(ref.current?.querySelectorAll<HTMLElement>("[data-rt-item]") ?? []);
    const at = items.indexOf(e.target as HTMLElement);
    if (at >= 0 && at !== active) setActive(at);
  };
  return { onKeyDown, onFocus };
}

export function Toolbar({ editor, onImage, linkOpen, setLinkOpen }: { editor: Editor; onImage: () => void; linkOpen: boolean; setLinkOpen: (open: boolean) => void }) {
  const s = useToolbarState(editor);
  const bar = useRef<HTMLDivElement>(null);
  const roving = useRoving(bar);
  const chain = () => editor.chain().focus();
  const block = BLOCKS.find((b) => b.id === s.block) ?? BLOCKS[0];
  const align = ALIGNS.find((a) => a.id === s.align) ?? ALIGNS[0];
  const noMarks = !s.canMark && !s.code;
  // The alt-text box stays while it has focus, whatever the editor's selection does meanwhile.
  const [altFocus, setAltFocus] = useState(false);

  return (
    <div className="rt-head">
      <div ref={bar} role="toolbar" aria-label="Formatting" aria-orientation="horizontal" className="rt-tb" onKeyDown={roving.onKeyDown} onFocus={roving.onFocus}>
        <div className="rt-grp">
          <MenuBtn
            label={`Text style: ${block.label}`}
            tip="Text style"
            icon={block.icon}
            disabled={!s.canBlock}
            items={BLOCKS.map((b) => ({
              id: b.id,
              label: b.label,
              icon: b.icon,
              checked: s.block === b.id,
              run: () => (b.id === "p" ? chain().setParagraph().run() : chain().setNode("heading", { level: Number(b.id.slice(1)) }).run()),
            }))}
          />
        </div>
        <div className="rt-grp">
          <Btn icon="bold" label="Bold" tip={`Bold  ${MOD}B`} pressed={s.bold} disabled={noMarks} onRun={() => chain().toggleBold().run()} />
          <Btn icon="italic" label="Italic" tip={`Italic  ${MOD}I`} pressed={s.italic} disabled={noMarks} onRun={() => chain().toggleItalic().run()} />
          <Btn icon="underline" label="Underline" tip={`Underline  ${MOD}U`} pressed={s.underline} disabled={noMarks} onRun={() => chain().toggleUnderline().run()} />
          <Btn icon="strike" label="Strikethrough" tip={`Strikethrough  ${MOD}${SHIFT}S`} pressed={s.strike} disabled={noMarks} onRun={() => chain().toggleStrike().run()} />
          <Btn icon="code" label="Inline code" tip={`Inline code  ${MOD}E`} pressed={s.code} onRun={() => chain().toggleCode().run()} />
          <span className="rt-menu-wrap">
            <Btn icon="link" label={s.link ? "Edit link" : "Link"} tip={`Link  ${MOD}K`} data-on={s.link || undefined} aria-expanded={linkOpen} aria-haspopup="dialog" data-rt-link-btn="" onRun={() => setLinkOpen(!linkOpen)} />
            {linkOpen ? <LinkPanel editor={editor} href={s.href} onClose={() => setLinkOpen(false)} /> : null}
          </span>
          <MenuBtn
            label="Text colour"
            icon="color"
            disabled={noMarks}
            items={[
              { id: "default", label: "Default", swatch: "var(--ink2)", checked: !s.color, run: () => chain().setMark("textStyle", { color: null }).removeEmptyTextStyle().run() },
              ...PALETTE.map((c) => ({ id: c, label: COLOR_LABEL[c], swatch: `var(--${c})`, checked: s.color === c, run: () => chain().setMark("textStyle", { color: c }).run() })),
            ]}
          >
            <span className="rt-color-bar" style={{ background: s.color ? `var(--${s.color})` : "currentColor" }} aria-hidden="true" />
          </MenuBtn>
        </div>
        <div className="rt-grp">
          <Btn icon="bullet" label="Bulleted list" tip={`Bulleted list  ${MOD}${SHIFT}8`} pressed={s.bullet} onRun={() => chain().toggleBulletList().run()} />
          <Btn icon="ordered" label="Numbered list" tip={`Numbered list  ${MOD}${SHIFT}7`} pressed={s.ordered} onRun={() => chain().toggleOrderedList().run()} />
          <Btn icon="quote" label="Quote" tip={`Quote  ${MOD}${SHIFT}B`} pressed={s.quote} onRun={() => chain().toggleBlockquote().run()} />
          <MenuBtn
            label={align.label}
            tip="Alignment"
            icon={align.icon}
            disabled={!s.canAlign}
            items={ALIGNS.map((a) => ({
              id: a.id,
              label: a.label,
              icon: a.icon,
              checked: s.align === a.id,
              run: () => (a.id === "left" ? chain().unsetTextAlign().run() : chain().setTextAlign(a.id).run()),
            }))}
          />
        </div>
        <div className="rt-grp">
          <Btn icon="divider" label="Divider" onRun={() => chain().setHorizontalRule().run()} />
          <Btn icon="image" label="Image" tip="Image from the media library" onRun={onImage} />
          <Btn
            icon="table"
            label="Table"
            tip={s.table ? "Already in a table" : "Table (3 × 3)"}
            disabled={s.table}
            onRun={() => chain().insertTable({ rows: 3, cols: 3, withHeaderRow: true }).run()}
          />
        </div>
        <div className="rt-grp rt-grp-end">
          <Btn icon="undo" label="Undo" tip={`Undo  ${MOD}Z`} disabled={!s.undo} onRun={() => chain().undo().run()} />
          <Btn icon="redo" label="Redo" tip={`Redo  ${MOD}${SHIFT}Z`} disabled={!s.redo} onRun={() => chain().redo().run()} />
        </div>
      </div>
      {s.table ? <TableBar editor={editor} /> : null}
      {s.image || altFocus ? <ImageBar editor={editor} alt={s.alt} onFocusChange={setAltFocus} /> : null}
    </div>
  );
}

function TableBar({ editor }: { editor: Editor }) {
  const chain = () => editor.chain().focus();
  const act = (icon: IconName, label: string, run: () => void, danger = false) => (
    <button type="button" className={`rt-act${danger ? " rt-act-danger" : ""}`} onMouseDown={(e) => e.preventDefault()} onClick={run}>
      <Icon name={icon} size={16} />
      {label}
    </button>
  );
  return (
    <div role="group" aria-label="Table" className="rt-ctx">
      {act("rowAdd", "Row above", () => chain().addRowBefore().run())}
      {act("rowAdd", "Row below", () => chain().addRowAfter().run())}
      {act("colAdd", "Column left", () => chain().addColumnBefore().run())}
      {act("colAdd", "Column right", () => chain().addColumnAfter().run())}
      {act("rowDel", "Delete row", () => chain().deleteRow().run())}
      {act("colDel", "Delete column", () => chain().deleteColumn().run())}
      {act("trash", "Delete table", () => chain().deleteTable().run(), true)}
    </div>
  );
}

function ImageBar({ editor, alt, onFocusChange }: { editor: Editor; alt: string; onFocusChange: (focused: boolean) => void }) {
  const id = useId();
  return (
    <div role="group" aria-label="Image" className="rt-ctx">
      <label htmlFor={id} className="rt-ctx-label">
        Alt text
      </label>
      <input
        id={id}
        className="rt-input rt-alt"
        type="text"
        maxLength={300}
        placeholder="Describe the picture (empty if decorative)"
        value={alt}
        onFocus={() => onFocusChange(true)}
        onBlur={() => onFocusChange(false)}
        onChange={(e) => editor.chain().updateAttributes("image", { alt: e.target.value }).run()}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === "Escape") {
            e.preventDefault();
            editor.commands.focus();
          }
        }}
      />
      <button type="button" className="rt-act rt-act-danger" onMouseDown={(e) => e.preventDefault()} onClick={() => editor.chain().focus().deleteSelection().run()}>
        <Icon name="trash" size={16} />
        Remove image
      </button>
    </div>
  );
}

"use client";

import { useCallback, useEffect, useImperativeHandle, useRef, useState } from "react";
import { MediaPicker } from "@/components/admin/media-picker";
import { useFieldError } from "@/components/admin/form/editor-form";
import { blocksToEditorHtml, cleanHref, isLibraryImage, textToBlocks, type Align, type Block, type ImageWidth } from "@/modules/email/rich";
import { domToBlocks } from "./dom";

export type EditorHandle = { load: (blocks: Block[]) => void; isEmpty: () => boolean };

type Panel = null | "link" | "button";
/** What the toolbar shows for the selected button or picture (the element itself lives in a ref). */
type Fig = { block: string; align: string; width: string; alt: string; href: string; label: string; src: string } | null;
const snapshot = (el: HTMLElement | null): Fig =>
  el
    ? {
        block: el.dataset.block ?? "",
        align: el.dataset.align ?? "left",
        width: el.dataset.width ?? "100",
        alt: el.dataset.alt ?? "",
        href: el.dataset.href ?? "",
        label: el.dataset.label ?? "",
        src: el.dataset.src ?? "",
      }
    : null;
type Marks = { bold: boolean; italic: boolean; underline: boolean; ul: boolean; ol: boolean; quote: boolean; block: string; align: Align };
const NO_MARKS: Marks = { bold: false, italic: false, underline: false, ul: false, ol: false, quote: false, block: "p", align: "left" };

const exec = (cmd: string, value?: string) => document.execCommand(cmd, false, value);

/**
 * The composer's writing page. It edits ordinary HTML in the browser, but only the blocks that
 * `domToBlocks` reads ever leave it (a JSON field, `name`), and the server renders those itself.
 */
export function RichEditor({
  name,
  initial,
  onChange,
  ref,
  label = "Message",
  placeholder = "Write your message…",
}: {
  name: string;
  initial: Block[];
  onChange?: (blocks: Block[]) => void;
  ref?: React.Ref<EditorHandle>;
  label?: string;
  placeholder?: string;
}) {
  const page = useRef<HTMLDivElement>(null);
  const range = useRef<Range | null>(null);
  const [json, setJson] = useState(() => JSON.stringify(initial));
  const [empty, setEmpty] = useState(initial.length === 0);
  const [marks, setMarks] = useState<Marks>(NO_MARKS);
  const [panel, setPanel] = useState<Panel>(null);
  const figRef = useRef<HTMLElement | null>(null);
  const [fig, setFig] = useState<Fig>(null);
  const [picker, setPicker] = useState(false);
  const [note, setNote] = useState("");
  const error = useFieldError(name);
  const onChangeRef = useRef(onChange);
  useEffect(() => {
    onChangeRef.current = onChange;
  }, [onChange]);

  const sync = useCallback(() => {
    const el = page.current;
    if (!el) return;
    const blocks = domToBlocks(el);
    setJson(JSON.stringify(blocks));
    setEmpty(blocks.length === 0 && !el.querySelector("figure,hr,li"));
    onChangeRef.current?.(blocks);
  }, []);

  const selectFigure = useCallback((el: HTMLElement | null) => {
    figRef.current?.removeAttribute("data-selected");
    figRef.current = el;
    el?.setAttribute("data-selected", "");
    setFig(snapshot(el));
  }, []);

  const load = useCallback(
    (blocks: Block[]) => {
      if (!page.current) return;
      page.current.innerHTML = blocksToEditorHtml(blocks);
      figRef.current = null;
      setFig(null);
      sync();
    },
    [sync],
  );

  useImperativeHandle(ref, () => ({ load, isEmpty: () => domToBlocks(page.current!).length === 0 }), [load]);

  useEffect(() => {
    const el = page.current!;
    el.innerHTML = blocksToEditorHtml(initial);
    exec("defaultParagraphSeparator", "p");
    // Read once so the preview starts from the cleaned blocks.
    sync();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- the initial content loads once
  }, []);

  // Remember the caret inside the page, and reflect the formatting under it in the toolbar.
  useEffect(() => {
    const onSel = () => {
      const sel = document.getSelection();
      const el = page.current;
      if (!sel || !sel.rangeCount || !el || !el.contains(sel.anchorNode)) return;
      range.current = sel.getRangeAt(0).cloneRange();
      const node = sel.anchorNode instanceof Element ? sel.anchorNode : sel.anchorNode?.parentElement;
      const blockEl = node?.closest("h2,h3,blockquote,p,li,div");
      const style = blockEl instanceof HTMLElement ? blockEl.style.textAlign || blockEl.getAttribute("align") || "" : "";
      setMarks({
        bold: document.queryCommandState("bold"),
        italic: document.queryCommandState("italic"),
        underline: document.queryCommandState("underline"),
        ul: document.queryCommandState("insertUnorderedList"),
        ol: document.queryCommandState("insertOrderedList"),
        quote: !!node?.closest("blockquote"),
        block: node?.closest("h2") ? "h2" : node?.closest("h3") ? "h3" : "p",
        align: style === "center" || style === "right" ? style : "left",
      });
    };
    document.addEventListener("selectionchange", onSel);
    return () => document.removeEventListener("selectionchange", onSel);
  }, []);

  const restore = () => {
    const el = page.current!;
    const sel = document.getSelection();
    // A live selection inside the page wins (the toolbar's select keeps it there): the saved range
    // can lag one selectionchange behind. Text fields in the panels take the selection away, so
    // after those the saved range is used.
    if (sel && sel.rangeCount && el.contains(sel.getRangeAt(0).startContainer)) range.current = sel.getRangeAt(0).cloneRange();
    el.focus();
    if (sel && range.current && el.contains(range.current.startContainer)) {
      sel.removeAllRanges();
      sel.addRange(range.current);
    } else if (sel) {
      const r = document.createRange();
      r.selectNodeContents(el);
      r.collapse(false);
      sel.removeAllRanges();
      sel.addRange(r);
    }
  };

  const run = (cmd: string, value?: string) => {
    restore();
    exec(cmd, value);
    sync();
  };

  const insertBlocks = (blocks: Block[]) => {
    restore();
    const html = blocksToEditorHtml(blocks);
    if (blocks.length === 1 && blocks[0]!.t === "p") exec("insertHTML", html.replace(/^<p[^>]*>|<\/p>$/g, ""));
    else exec("insertHTML", html);
    sync();
  };

  const insertFigure = (b: Block) => {
    restore();
    exec("insertHTML", `${blocksToEditorHtml([b])}<p><br></p>`);
    sync();
  };

  const setBlock = (tag: string) => {
    run("formatBlock", tag === "p" ? "P" : tag.toUpperCase());
  };

  const align = (a: Align) => {
    const f = figRef.current;
    if (f) {
      f.dataset.align = a;
      sync();
      setFig(snapshot(f));
      return;
    }
    run(a === "center" ? "justifyCenter" : a === "right" ? "justifyRight" : "justifyLeft");
  };

  // ------------------------------------------------------------------ link panel
  const [linkUrl, setLinkUrl] = useState("");
  const [linkErr, setLinkErr] = useState("");
  const [hasLink, setHasLink] = useState(false);
  const currentLink = () => {
    const n = range.current?.startContainer;
    const el = n instanceof Element ? n : n?.parentElement;
    return el?.closest("a") ?? null;
  };
  const openLink = () => {
    setPanel("link");
    setLinkErr("");
    const a = currentLink();
    setHasLink(!!a);
    setLinkUrl(a?.getAttribute("href") ?? "");
  };
  const applyLink = () => {
    const href = cleanHref(linkUrl);
    if (!href) return setLinkErr("Use a full web address, an email address or a phone number.");
    const a = currentLink();
    restore();
    if (a) a.setAttribute("href", href);
    else if (range.current?.collapsed) exec("insertHTML", `<a href="${href.replace(/"/g, "&quot;")}">${linkUrl.trim().replace(/[<>&]/g, "")}</a>`);
    else exec("createLink", href);
    setPanel(null);
    sync();
  };
  const removeLink = () => {
    const a = currentLink();
    restore();
    if (a && range.current?.collapsed) {
      const r = document.createRange();
      r.selectNodeContents(a);
      const sel = document.getSelection()!;
      sel.removeAllRanges();
      sel.addRange(r);
    }
    exec("unlink");
    setPanel(null);
    sync();
  };

  // ------------------------------------------------------------------ button panel
  const [btnLabel, setBtnLabel] = useState("");
  const [btnHref, setBtnHref] = useState("");
  const [btnErr, setBtnErr] = useState("");
  const openButton = (current?: Fig) => {
    setPanel("button");
    setBtnErr("");
    setBtnLabel(current?.label ?? "");
    setBtnHref(current?.href ?? "");
  };
  const applyButton = () => {
    const href = cleanHref(btnHref);
    const label = btnLabel.trim().slice(0, 60);
    if (!label) return setBtnErr("Add the button text.");
    if (!href) return setBtnErr("Add a full link for the button.");
    const f = figRef.current;
    if (f?.dataset.block === "button") {
      f.dataset.label = label;
      f.dataset.href = href;
      f.querySelector(".ce-btn")!.textContent = label;
      sync();
      setFig(snapshot(f));
    } else insertFigure({ t: "button", label, href, align: "left" });
    setPanel(null);
  };

  // ------------------------------------------------------------------ pictures
  const setImage = (key: "width" | "alt" | "href", v: string) => {
    const f = figRef.current;
    if (!f) return;
    if (key === "href") {
      const h = v.trim() ? cleanHref(v) : "";
      if (h === null) return;
      if (h) f.dataset.href = h;
      else delete f.dataset.href;
    } else f.dataset[key] = v;
    if (key === "alt") f.querySelector("img")?.setAttribute("alt", v);
    sync();
    setFig(snapshot(f));
  };
  const removeFigure = () => {
    figRef.current?.remove();
    figRef.current = null;
    setFig(null);
    sync();
  };

  const curAlign = fig ? fig.align : marks.align;

  return (
    <div className="ec-editor" data-invalid={error ? "" : undefined}>
      <div className="ec-tools" role="toolbar" aria-label="Formatting">
        <select
          className="ec-style"
          aria-label="Text style"
          value={marks.block}
          onChange={(e) => setBlock(e.target.value)}
        >
          <option value="p">Text</option>
          <option value="h2">Heading</option>
          <option value="h3">Subheading</option>
        </select>
        <span className="ec-sep" aria-hidden="true" />
        <Tb label="Bold" kbd="⌘B" pressed={marks.bold} onClick={() => run("bold")} icon={<b>B</b>} />
        <Tb label="Italic" kbd="⌘I" pressed={marks.italic} onClick={() => run("italic")} icon={<i style={{ fontFamily: "Georgia, serif" }}>I</i>} />
        <Tb label="Underline" kbd="⌘U" pressed={marks.underline} onClick={() => run("underline")} icon={<u>U</u>} />
        <Tb label="Link" kbd="⌘K" pressed={panel === "link"} onClick={openLink} icon={<Icon d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1" />} />
        <span className="ec-sep" aria-hidden="true" />
        <Tb label="Bulleted list" pressed={marks.ul} onClick={() => run("insertUnorderedList")} icon={<Icon d="M9 6h11M9 12h11M9 18h11M4.5 6h.01M4.5 12h.01M4.5 18h.01" />} />
        <Tb label="Numbered list" pressed={marks.ol} onClick={() => run("insertOrderedList")} icon={<Icon d="M10 6h10M10 12h10M10 18h10M4 5h1v4M4 9h2M4 14.5a1 1 0 0 1 2 .5L4 18h2" />} />
        <Tb label="Quote" pressed={marks.quote} onClick={() => setBlock(marks.quote ? "p" : "blockquote")} icon={<Icon d="M7 7h4v5c0 3-2 5-4 5M14 7h4v5c0 3-2 5-4 5" />} />
        <span className="ec-sep" aria-hidden="true" />
        <Tb label="Align left" pressed={curAlign === "left"} onClick={() => align("left")} icon={<Icon d="M4 6h16M4 12h10M4 18h13" />} />
        <Tb label="Center" pressed={curAlign === "center"} onClick={() => align("center")} icon={<Icon d="M4 6h16M7 12h10M5.5 18h13" />} />
        <Tb label="Align right" pressed={curAlign === "right"} onClick={() => align("right")} icon={<Icon d="M4 6h16M10 12h10M7 18h13" />} />
        <span className="ec-sep" aria-hidden="true" />
        <Tb label="Button" pressed={panel === "button"} onClick={() => openButton()} icon={<Icon d="M4 8a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2zM8 12h8" />} />
        <Tb label="Picture" pressed={undefined} onClick={() => setPicker(true)} icon={<Icon d="M4 6a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2zM4 16l5-5 4 4 2-2 5 5M15 9h.01" />} />
        <Tb label="Divider" pressed={undefined} onClick={() => run("insertHorizontalRule")} icon={<Icon d="M4 12h16" />} />
        <span className="ec-sep" aria-hidden="true" />
        <Tb label="Clear formatting" pressed={undefined} onClick={() => { run("removeFormat"); setBlock("p"); }} icon={<Icon d="M6 6h12M12 6l-3 12M15 15l5 5M20 15l-5 5" />} />
      </div>

      {panel === "link" ? (
        <div className="ec-pop" role="group" aria-label="Link">
          <input
            className="input"
            autoFocus
            placeholder="https://, an email address or a phone number"
            value={linkUrl}
            aria-label="Link address"
            aria-invalid={linkErr ? true : undefined}
            onChange={(e) => setLinkUrl(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                applyLink();
              } else if (e.key === "Escape") setPanel(null);
            }}
          />
          <button type="button" className="btn bp a-btn a-btn-sm" onClick={applyLink}>
            Apply
          </button>
          {hasLink ? (
            <button type="button" className="btn bs a-btn a-btn-sm" onClick={removeLink}>
              Remove link
            </button>
          ) : null}
          <button type="button" className="ec-x" aria-label="Close" onClick={() => setPanel(null)}>
            ×
          </button>
          {linkErr ? <p className="a-err ec-pop-err">{linkErr}</p> : null}
        </div>
      ) : null}

      {panel === "button" ? (
        <div className="ec-pop" role="group" aria-label="Button">
          <input className="input" autoFocus placeholder="Button text, e.g. View the proposal" maxLength={60} value={btnLabel} aria-label="Button text" onChange={(e) => setBtnLabel(e.target.value)} />
          <input
            className="input"
            placeholder="https://"
            value={btnHref}
            aria-label="Button link"
            onChange={(e) => setBtnHref(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                applyButton();
              }
            }}
          />
          <button type="button" className="btn bp a-btn a-btn-sm" onClick={applyButton}>
            {fig?.block === "button" ? "Update" : "Insert"}
          </button>
          <button type="button" className="ec-x" aria-label="Close" onClick={() => setPanel(null)}>
            ×
          </button>
          {btnErr ? <p className="a-err ec-pop-err">{btnErr}</p> : null}
        </div>
      ) : null}

      {fig?.block === "image" ? (
        <div className="ec-pop" role="group" aria-label="Picture">
          <span className="ec-pop-l">Width</span>
          <span className="seg ec-seg">
            {([25, 50, 75, 100] as ImageWidth[]).map((w) => (
              <button key={w} type="button" className="sg" aria-pressed={fig.width === String(w)} onClick={() => setImage("width", String(w))}>
                {w === 100 ? "Full" : `${w}%`}
              </button>
            ))}
          </span>
          <input className="input" placeholder="Describe the picture (alt text)" maxLength={200} defaultValue={fig.alt} key={`alt-${fig.src}`} aria-label="Alt text" onBlur={(e) => setImage("alt", e.target.value)} />
          <input className="input" placeholder="Link (optional)" defaultValue={fig.href} key={`href-${fig.src}`} aria-label="Picture link" onBlur={(e) => setImage("href", e.target.value)} />
          <button type="button" className="btn bs a-btn a-btn-sm" onClick={removeFigure}>
            Remove
          </button>
        </div>
      ) : null}
      {fig?.block === "button" && panel !== "button" ? (
        <div className="ec-pop" role="group" aria-label="Button">
          <span className="ec-pop-l">Button: {fig.label}</span>
          <button type="button" className="btn bs a-btn a-btn-sm" onClick={() => openButton(fig)}>
            Edit
          </button>
          <button type="button" className="btn bs a-btn a-btn-sm" onClick={removeFigure}>
            Remove
          </button>
        </div>
      ) : null}
      {note ? (
        <p className="a-banner ec-note" data-tone="error" role="alert">
          {note}
        </p>
      ) : null}

      <div
        ref={page}
        className="ec-page"
        contentEditable
        suppressContentEditableWarning
        role="textbox"
        aria-multiline="true"
        aria-label={label}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? `${name}-err` : undefined}
        data-empty={empty ? "" : undefined}
        data-placeholder={placeholder}
        onInput={sync}
        onClick={(e) => {
          const el = (e.target as Element).closest("figure");
          selectFigure(el instanceof HTMLElement && page.current?.contains(el) ? el : null);
          if (!el && panel === "button") setPanel(null);
        }}
        onKeyDown={(e) => {
          if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
            e.preventDefault();
            openLink();
          } else if (fig && (e.key === "Backspace" || e.key === "Delete")) {
            e.preventDefault();
            removeFigure();
          } else if (fig) selectFigure(null);
        }}
        onPaste={(e) => {
          e.preventDefault();
          const html = e.clipboardData.getData("text/html");
          const text = e.clipboardData.getData("text/plain");
          const blocks = html ? domToBlocks(new DOMParser().parseFromString(html, "text/html").body) : textToBlocks(text);
          if (blocks.length) insertBlocks(blocks);
        }}
        onDrop={(e) => {
          if (e.dataTransfer.files.length) {
            e.preventDefault();
            setNote("Add pictures with the Picture button, so they come from the media library.");
          }
        }}
      />
      <input type="hidden" name={name} value={json} />
      {error ? (
        <p id={`${name}-err`} className="a-err ec-row-err">
          {error}
        </p>
      ) : null}

      <MediaPicker
        open={picker}
        onClose={() => setPicker(false)}
        onPick={(item) => {
          setNote("");
          if (!isLibraryImage(item.url)) return setNote("That picture isn't in the Cloudinary library, so it can't go in an email.");
          insertFigure({ t: "image", src: item.url, alt: item.alt ?? "", width: 100, align: "left" });
        }}
      />
    </div>
  );
}

function Tb({ label, pressed, onClick, icon, kbd }: { label: string; pressed: boolean | undefined; onClick: () => void; icon: React.ReactNode; kbd?: string }) {
  return (
    <button
      type="button"
      className="ec-tb"
      aria-label={label}
      title={kbd ? `${label} (${kbd})` : label}
      aria-pressed={pressed}
      onMouseDown={(e) => e.preventDefault()}
      onClick={onClick}
    >
      {icon}
    </button>
  );
}

function Icon({ d }: { d: string }) {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={d} />
    </svg>
  );
}

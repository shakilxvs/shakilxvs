"use client";

import "./media/media.css";
import { useCallback, useEffect, useId, useRef, useState } from "react";
import { listMedia, type MediaItem } from "@/modules/media/actions";
import { thumbUrl } from "./media-client";
import { AltEditor } from "./media/alt-editor";
import { Dropzone } from "./media/dropzone";
import { Icon, KIND_LABEL, KindIcon } from "./media/icons";
import { LinkImport } from "./media/link-import";
import { addSelected, fileName, gridMove, matchesQuery, prependUnique, toggleSelected } from "./media/upload-core";

export type MediaPickerProps = {
  open: boolean;
  onClose: () => void;
  /** Single mode: the chosen file. Multi mode without `onPickMany`: called once per file, in order. */
  onPick?: (item: MediaItem) => void;
  /** Multi mode: every chosen file at once, in the order they were selected. */
  onPickMany?: (items: MediaItem[]) => void;
  /** Choose several files (galleries). Default false. */
  multiple?: boolean;
  /** Multi mode: at most this many (e.g. the room left in a gallery). */
  max?: number;
  /** Which files are listed; uploads follow ("image" takes pictures only). Default "image". */
  kind?: MediaItem["kind"] | "any";
};

/** How many files a search shows. */
const LIMIT = 90;

/**
 * The media library dialog: upload (drop, browse, paste), import a Cloudinary link, search, and
 * choose one file (`onPick`) or several (`multiple` + `onPickMany`). New uploads come first and are
 * selected for you; alt text is written on the file itself. Full screen on phones.
 */
export function MediaPicker(props: MediaPickerProps) {
  const { open, onClose } = props;
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();

  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);

  return (
    <dialog ref={ref} className="a-dialog a-wide mz-dialog" aria-labelledby={titleId} onClose={onClose}>
      {/* Mounted only while open: closed pickers (one per image field) cost nothing and listen to nothing. */}
      {open ? <PickerBody {...props} titleId={titleId} /> : null}
    </dialog>
  );
}

function PickerBody({ onClose, onPick, onPickMany, multiple = false, max, kind = "image", titleId }: MediaPickerProps & { titleId: string }) {
  const cap = multiple ? Math.max(1, max ?? Infinity) : 1;
  const uid = useId();
  const gridRef = useRef<HTMLDivElement>(null);
  /** Server results for the current search (null until the first answer). */
  const [server, setServer] = useState<MediaItem[] | null>(null);
  /** Uploaded or imported while the picker is open, newest first. */
  const [added, setAdded] = useState<MediaItem[]>([]);
  /** Alt text saved while the picker is open, so a pick carries it. */
  const [alts, setAlts] = useState<Record<string, string>>({});
  /** Files uploaded here: their alt text is written in the upload list. */
  const [rowIds, setRowIds] = useState<string[]>([]);
  const [uploads, setUploads] = useState<boolean | null>(null);
  const [cloud, setCloud] = useState<string | undefined>(undefined);
  const [error, setError] = useState("");
  const [q, setQ] = useState("");
  const [reload, setReload] = useState(0);
  const [selected, setSelected] = useState<MediaItem[]>([]);
  const [focusId, setFocusId] = useState<string | null>(null);
  const [atLimit, setAtLimit] = useState(false);

  useEffect(() => {
    let live = true;
    const t = setTimeout(
      () => {
        listMedia(q, LIMIT)
          .then((r) => {
            if (!live) return;
            setServer(r.items);
            setUploads(r.uploads);
            setCloud(r.cloud);
            setError("");
          })
          .catch(() => {
            if (live) setError("Could not load the library.");
          });
      },
      q ? 220 : 0,
    );
    return () => {
      live = false;
      clearTimeout(t);
    };
  }, [q, reload]);

  const ofKind = (it: MediaItem) => kind === "any" || it.kind === kind;
  const withAlt = (it: MediaItem): MediaItem => (alts[it.id] === undefined ? it : { ...it, alt: alts[it.id] });
  const visible = prependUnique(
    added.filter((it) => ofKind(it) && matchesQuery(withAlt(it), q)),
    (server ?? []).filter(ofKind),
  ).map(withAlt);
  const isSelected = (it: MediaItem) => selected.some((s) => s.id === it.id);
  const isNew = (it: MediaItem) => added.some((a) => a.id === it.id);
  const tabId = visible.some((v) => v.id === focusId) ? focusId : (visible.find(isSelected)?.id ?? visible[0]?.id);

  const remember = useCallback(
    (item: MediaItem, fromUpload: boolean) => {
      setAdded((a) => [item, ...a.filter((x) => x.id !== item.id)]);
      if (fromUpload) setRowIds((r) => [...r, item.id]);
      setSelected((s) => addSelected(s, item, multiple, cap));
      setFocusId(item.id);
    },
    [multiple, cap],
  );
  const onUploaded = useCallback((item: MediaItem) => remember(item, true), [remember]);
  const onAltSaved = useCallback((item: MediaItem) => setAlts((m) => ({ ...m, [item.id]: item.alt })), []);

  const toggle = (it: MediaItem) => {
    setFocusId(it.id);
    if (multiple && !isSelected(it) && selected.length >= cap) return setAtLimit(true);
    setAtLimit(false);
    setSelected(toggleSelected(selected, it, multiple, cap));
  };

  const finish = (items: MediaItem[]) => {
    const chosen = items.map(withAlt);
    if (!chosen.length) return;
    if (!multiple) onPick?.(chosen[0]);
    else if (onPickMany) onPickMany(chosen);
    else for (const it of chosen) onPick?.(it);
    onClose();
  };

  /** Double-click or Enter on a tile: that file now (single), or the selection with it (multi). */
  const pickNow = (it: MediaItem) => finish(multiple ? addSelected(selected, it, true, cap) : [it]);

  const onGridKey = (e: React.KeyboardEvent<HTMLDivElement>) => {
    const tiles = Array.from(gridRef.current?.querySelectorAll<HTMLElement>('[role="option"]') ?? []);
    const i = tiles.findIndex((el) => el === document.activeElement);
    if (i < 0 || !visible[i]) return;
    if (e.key === " ") {
      e.preventDefault();
      return toggle(visible[i]);
    }
    if (e.key === "Enter") {
      e.preventDefault();
      return pickNow(visible[i]);
    }
    const top = tiles[0].offsetTop;
    let cols = 0;
    for (const t of tiles) {
      if (t.offsetTop !== top) break;
      cols++;
    }
    const next = gridMove(i, e.key, tiles.length, cols);
    if (next === null) return;
    e.preventDefault();
    tiles[next].focus();
    setFocusId(visible[next].id);
  };

  const n = selected.length;
  const one = n === 1 ? withAlt(selected[0]) : null;
  // One library file chosen: its alt text can be fixed right here (new uploads have theirs above).
  const footAlt = one && !rowIds.includes(one.id) ? one : null;
  const noun = kind === "image" ? "images" : kind === "video" ? "videos" : kind === "audio" ? "audio files" : "files";
  const loading = server === null && !error;

  return (
    <>
      <div className="mz-head">
        <div>
          <h2 id={titleId}>Media library</h2>
          <p>{multiple ? `Choose ${noun}, or add new ones.` : `Choose a file, or add a new one.`}</p>
        </div>
        <button type="button" className="a-icon-btn" aria-label="Close" onClick={onClose}>
          <Icon name="close" size={18} />
        </button>
      </div>

      <div className="mz-body">
        <Dropzone
          uploads={uploads !== false}
          cloud={cloud}
          kind={kind === "image" ? "image" : "any"}
          compact={Boolean(server?.length || added.length)}
          onUploaded={onUploaded}
          onAltSaved={onAltSaved}
        />
        <LinkImport cloud={cloud} defaultOpen={uploads === false} onAdded={(item) => remember(item, false)} />

        <section className="mz-lib" aria-labelledby={`${uid}-lib`}>
          <div className="mz-toolbar">
            <h3 id={`${uid}-lib`} className="mz-lib-h">
              Library
            </h3>
            <div className="mz-search">
              <Icon name="search" size={16} />
              <input
                className="input"
                type="search"
                value={q}
                onChange={(e) => setQ(e.target.value)}
                onKeyDown={(e) => {
                  // The picker can sit inside an editor form: Enter must not submit it.
                  if (e.key === "Enter") e.preventDefault();
                  // Escape clears a search first; the next one closes the dialog.
                  if (e.key === "Escape" && q) {
                    e.preventDefault();
                    e.stopPropagation();
                    setQ("");
                  }
                }}
                aria-label="Search the library"
                placeholder="Search alt text or file name"
                autoComplete="off"
              />
            </div>
          </div>

          {error && server === null ? (
            <div className="mz-state" role="alert">
              <p>{error}</p>
              <button
                type="button"
                className="btn bs a-btn a-btn-sm"
                onClick={() => {
                  setError("");
                  setReload((x) => x + 1);
                }}
              >
                Try again
              </button>
            </div>
          ) : loading ? (
            <>
              <p className="sr-only" role="status">
                Loading the library…
              </p>
              <div className="mz-grid" aria-hidden="true">
                {Array.from({ length: 8 }, (_, i) => (
                  <div key={i} className="mz-skel">
                    <span />
                    <span />
                  </div>
                ))}
              </div>
            </>
          ) : visible.length ? (
            <>
              {error ? (
                <p className="a-err" role="alert">
                  {error}
                </p>
              ) : null}
              <div
                ref={gridRef}
                className="mz-grid"
                role="listbox"
                aria-label={`Library ${noun}`}
                aria-multiselectable={multiple || undefined}
                onKeyDown={onGridKey}
              >
                {visible.map((it) => {
                  const sel = isSelected(it);
                  const label = it.alt || fileName(it.path);
                  return (
                    <div
                      key={it.id}
                      id={`${uid}-o-${it.id}`}
                      role="option"
                      aria-selected={sel}
                      tabIndex={it.id === tabId ? 0 : -1}
                      className="mz-tile"
                      title={label}
                      onClick={() => toggle(it)}
                      onDoubleClick={() => pickNow(it)}
                      onFocus={() => setFocusId(it.id)}
                    >
                      <span className="mz-thumb">
                        {it.kind === "image" ? (
                          // eslint-disable-next-line @next/next/no-img-element -- Cloudinary thumbnail; lazy so a big library stays light
                          <img src={thumbUrl(it, 360, 270)} alt="" loading="lazy" decoding="async" draggable={false} />
                        ) : (
                          <KindIcon kind={it.kind} />
                        )}
                        <span className="mz-check" aria-hidden="true">
                          <Icon name="check" size={14} />
                        </span>
                        {isNew(it) ? (
                          <span className="mz-badge" aria-hidden="true">
                            New
                          </span>
                        ) : null}
                      </span>
                      <span className="mz-tile-name">
                        {it.kind !== "image" ? <span className="sr-only">{KIND_LABEL[it.kind]}: </span> : null}
                        {label}
                      </span>
                    </div>
                  );
                })}
              </div>
            </>
          ) : (
            <div className="mz-state">
              {q ? (
                <>
                  <p>Nothing matches “{q}”.</p>
                  <button type="button" className="btn bs a-btn a-btn-sm" onClick={() => setQ("")}>
                    Clear search
                  </button>
                </>
              ) : (
                <p>
                  No {noun} yet.{" "}
                  {uploads === false ? "Import one with a Cloudinary link above." : "Drop, paste or browse above to add the first."}
                </p>
              )}
            </div>
          )}
        </section>
      </div>

      <div className="mz-foot">
        {footAlt ? (
          <div className="mz-foot-alt">
            <span className="mz-foot-thumb" aria-hidden="true">
              {footAlt.kind === "image" ? (
                // eslint-disable-next-line @next/next/no-img-element -- Cloudinary thumbnail of the selected file
                <img src={thumbUrl(footAlt, 96, 96)} alt="" draggable={false} />
              ) : (
                <KindIcon kind={footAlt.kind} size={18} />
              )}
            </span>
            <AltEditor
              key={footAlt.id}
              id={footAlt.id}
              alt={footAlt.alt}
              name={fileName(footAlt.path)}
              kind={footAlt.kind}
              onSaved={(alt) => onAltSaved({ ...footAlt, alt })}
            />
          </div>
        ) : null}
        <p className="mz-selcount" aria-live="polite" data-empty={n ? undefined : ""}>
          {n ? `${n}${multiple && Number.isFinite(cap) ? ` of ${cap}` : ""} selected` : multiple ? `Select ${noun} to add` : "Nothing selected"}
          {atLimit ? <span className="mz-limit"> · That’s the most you can add here.</span> : null}
        </p>
        <div className="mz-foot-actions">
          <button type="button" className="btn bs a-btn" onClick={onClose}>
            Cancel
          </button>
          <button type="button" className="btn bp a-btn" disabled={!n} onClick={() => finish(selected)}>
            Use selected
          </button>
        </div>
      </div>
    </>
  );
}

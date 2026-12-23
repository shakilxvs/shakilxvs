"use client";

import "@/components/admin/media/media.css";
import { useCallback, useEffect, useId, useRef, useState } from "react";
import { confirmDialog } from "@/components/admin/controls/confirm";
import { EmptyState } from "@/components/admin/empty-state";
import { thumbUrl } from "@/components/admin/media-client";
import { AltEditor } from "@/components/admin/media/alt-editor";
import { Dropzone } from "@/components/admin/media/dropzone";
import { Icon, KIND_LABEL, KindIcon } from "@/components/admin/media/icons";
import { LinkImport } from "@/components/admin/media/link-import";
import { fileName, matchesQuery, prependUnique } from "@/components/admin/media/upload-core";
import { listMedia, removeMedia, type MediaItem } from "@/modules/media/actions";

const LIMIT = 120;

/** The media page: add files (drop, browse, paste, or a Cloudinary link), search, write alt text, remove. */
export function MediaLibrary({ initial, uploads, cloud }: { initial: MediaItem[]; uploads: boolean; cloud: string }) {
  const uid = useId();
  const [server, setServer] = useState(initial);
  const [resultsFor, setResultsFor] = useState("");
  const [added, setAdded] = useState<MediaItem[]>([]);
  const [alts, setAlts] = useState<Record<string, string>>({});
  const [removed, setRemoved] = useState<string[]>([]);
  const [q, setQ] = useState("");
  const [error, setError] = useState("");
  const [note, setNote] = useState("");
  const first = useRef(true);

  useEffect(() => {
    // The first list comes from the server render.
    if (first.current) {
      first.current = false;
      return;
    }
    let live = true;
    const t = setTimeout(() => {
      listMedia(q, LIMIT)
        .then((r) => {
          if (!live) return;
          setServer(r.items);
          setResultsFor(q);
          setError("");
        })
        .catch(() => {
          if (live) setError("Could not search the library. Try again.");
        });
    }, 220);
    return () => {
      live = false;
      clearTimeout(t);
    };
  }, [q]);

  const add = useCallback((item: MediaItem) => setAdded((a) => [item, ...a.filter((x) => x.id !== item.id)]), []);
  const onAltSaved = useCallback((item: MediaItem) => setAlts((m) => ({ ...m, [item.id]: item.alt })), []);

  const withAlt = (it: MediaItem): MediaItem => (alts[it.id] === undefined ? it : { ...it, alt: alts[it.id] });
  const visible = prependUnique(
    added.filter((it) => matchesQuery(withAlt(it), q)),
    server,
  )
    .filter((it) => !removed.includes(it.id))
    .map(withAlt);
  const searching = q !== resultsFor;

  const remove = async (it: MediaItem) => {
    const name = fileName(it.path);
    const yes = await confirmDialog({
      title: `Remove “${name}” from the library?`,
      body: "Pages that already use it keep working, and the file stays in Cloudinary.",
      confirmLabel: "Remove",
    });
    if (!yes) return;
    const r = await removeMedia(it.id).catch(() => ({ ok: false }));
    if (r.ok) {
      setRemoved((x) => [...x, it.id]);
      setNote(`Removed ${name} from the library.`);
    } else setNote(`Could not remove ${name}. Try again.`);
  };

  const count = visible.length;
  return (
    <div className="mz-page">
      <section className="a-card mz-add" aria-label="Add files">
        <Dropzone uploads={uploads} cloud={cloud} kind="any" onUploaded={add} onAltSaved={onAltSaved} />
        <LinkImport cloud={cloud} defaultOpen={!uploads} onAdded={add} />
      </section>

      <section className="a-card" aria-labelledby={`${uid}-h`}>
        <div className="a-card-h mz-lib-head">
          <div className="mz-lib-title">
            <h2 id={`${uid}-h`}>Library</h2>
            <span className="a-hint" aria-live="polite">
              {searching ? "Searching…" : `${count} ${count === 1 ? "file" : "files"}${q ? " found" : ""}`}
            </span>
          </div>
          <div className="mz-search">
            <Icon name="search" size={16} />
            <input
              className="input"
              type="search"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              aria-label="Search the library"
              placeholder="Search alt text or file name"
              autoComplete="off"
            />
          </div>
        </div>
        <div className="mz-page-b">
          {error ? (
            <p className="a-err" role="alert">
              {error}
            </p>
          ) : null}
          <p className={note.startsWith("Could not") ? "a-err" : "a-hint"} role="status">
            {note}
          </p>
          {count ? (
            <ul className="mz-cards" aria-busy={searching || undefined}>
              {visible.map((it) => (
                <MediaCard key={it.id} item={it} isNew={added.some((a) => a.id === it.id)} onAltSaved={onAltSaved} onRemove={() => void remove(it)} />
              ))}
            </ul>
          ) : (
            <EmptyState icon={q ? "search" : "image"}>
              {q ? `No files match “${q}”.` : uploads ? "No files yet. Drop, paste or browse above to add the first." : "No files yet. Import one with a Cloudinary link above."}
            </EmptyState>
          )}
          {!q && server.length >= LIMIT ? <p className="a-hint mz-more">Showing the newest {LIMIT}. Search to find older files.</p> : null}
        </div>
      </section>
    </div>
  );
}

function MediaCard({ item, isNew, onAltSaved, onRemove }: { item: MediaItem; isNew: boolean; onAltSaved: (item: MediaItem) => void; onRemove: () => void }) {
  const name = fileName(item.path);
  const size = item.width && item.height ? `${item.width}×${item.height}` : null;
  return (
    <li className="mz-card">
      <a className="mz-thumb mz-card-thumb" href={item.url} target="_blank" rel="noreferrer" aria-label={`Open ${name} in a new tab`} draggable={false}>
        {item.kind === "image" ? (
          // eslint-disable-next-line @next/next/no-img-element -- Cloudinary thumbnail; lazy so a big library stays light
          <img src={thumbUrl(item, 440, 330)} alt="" loading="lazy" decoding="async" draggable={false} />
        ) : (
          <KindIcon kind={item.kind} />
        )}
        {isNew ? <span className="mz-badge">New</span> : null}
        <span className="mz-card-open" aria-hidden="true">
          <Icon name="open" size={14} />
        </span>
      </a>
      <div className="mz-card-meta">
        <div className="mz-card-text">
          <span className="mz-card-name" title={item.path}>
            {name}
          </span>
          <span className="mz-card-sub">
            {KIND_LABEL[item.kind]}
            {size ? ` · ${size}` : ""}
            {item.kind === "image" && !item.alt ? (
              <span className="a-pill mz-noalt" data-tone="warn">
                No alt text
              </span>
            ) : null}
          </span>
        </div>
        <button type="button" className="a-icon-btn" aria-label={`Remove ${name}`} title="Remove from the library" onClick={onRemove}>
          <Icon name="trash" size={17} />
        </button>
      </div>
      <AltEditor id={item.id} alt={item.alt} name={name} kind={item.kind} onSaved={(alt) => onAltSaved({ ...item, alt })} />
    </li>
  );
}

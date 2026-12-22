"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { searchAdmin, type SearchHit } from "@/modules/admin/search";
import { ADMIN_NAV } from "./nav";

type Entry = { label: string; hint: string; href: string; text: string };

const STATIC: Entry[] = ADMIN_NAV.flatMap((n) => [
  {
    label: n.label,
    hint: "Go to",
    href: n.href,
    text: `${n.label} ${n.keywords ?? ""}`.toLowerCase(),
  },
  ...(n.newHref && n.newLabel
    ? [
        {
          label: n.newLabel,
          hint: "Create",
          href: n.newHref,
          text: `new create add ${n.newLabel} ${n.label} ${n.keywords ?? ""}`.toLowerCase(),
        },
      ]
    : []),
]);

const isMac = () => /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent);
const noop = () => () => {};

/** Ctrl/Cmd+K palette: jump to an area, create something, or find content by title. */
export function CommandSearch() {
  const ref = useRef<HTMLDialogElement>(null);
  const router = useRouter();
  const [q, setQ] = useState("");
  const [hits, setHits] = useState<SearchHit[]>([]);
  const [active, setActive] = useState(0);
  const mac = useSyncExternalStore(noop, isMac, () => false);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        if (!ref.current?.open) ref.current?.showModal();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  useEffect(() => {
    const term = q.trim();
    if (term.length < 2) return;
    let live = true;
    const t = setTimeout(() => {
      searchAdmin(term)
        .then((r) => live && setHits(r))
        .catch(() => live && setHits([]));
    }, 180);
    return () => {
      live = false;
      clearTimeout(t);
    };
  }, [q]);

  const entries = useMemo<Entry[]>(() => {
    const term = q.trim().toLowerCase();
    const base = term ? STATIC.filter((e) => e.text.includes(term) || e.label.toLowerCase().includes(term)) : STATIC.filter((e) => e.hint === "Go to");
    const found =
      term.length >= 2
        ? hits.map((h) => ({
            label: h.title,
            hint: h.kind,
            href: h.href,
            text: "",
          }))
        : [];
    return [...base, ...found].slice(0, 14);
  }, [q, hits]);

  // Keep the highlighted result in view while moving with the arrow keys.
  useEffect(() => {
    document.getElementById(`a-cmd-${active}`)?.scrollIntoView({ block: "nearest" });
  }, [active]);

  const close = () => {
    ref.current?.close();
    setQ("");
    setActive(0);
  };

  return (
    <>
      <button
        type="button"
        className="a-srch"
        onClick={() => ref.current?.showModal()}
        aria-haspopup="dialog"
        aria-keyshortcuts={mac ? "Meta+K" : "Control+K"}
      >
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
          <circle cx="11" cy="11" r="7" />
          <path d="M20 20l-4-4" />
        </svg>
        <span className="a-srch-t">Search</span>
        <kbd className="a-srch-k" aria-hidden="true">
          {mac ? "⌘K" : "Ctrl K"}
        </kbd>
      </button>
      <dialog ref={ref} className="a-dialog" aria-label="Search the console" onClose={() => setQ("")}>
        <input
          className="a-cmd-in"
          autoFocus
          placeholder="Search pages, content and actions"
          aria-label="Search"
          role="combobox"
          aria-expanded="true"
          aria-controls="a-cmd-list"
          aria-activedescendant={entries[active] ? `a-cmd-${active}` : undefined}
          value={q}
          onChange={(e) => {
            setQ(e.target.value);
            setActive(0);
          }}
          onKeyDown={(e) => {
            if (e.key === "ArrowDown") {
              e.preventDefault();
              setActive((a) => Math.min(a + 1, entries.length - 1));
            } else if (e.key === "ArrowUp") {
              e.preventDefault();
              setActive((a) => Math.max(a - 1, 0));
            } else if (e.key === "Enter" && entries[active]) {
              e.preventDefault();
              router.push(entries[active].href);
              close();
            }
          }}
        />
        <ul id="a-cmd-list" className="a-cmd-list" role="listbox" aria-label="Results" hidden={!entries.length}>
          {entries.map((e, i) => (
            <li key={`${e.href}-${i}`} role="presentation">
              <Link id={`a-cmd-${i}`} href={e.href} role="option" aria-selected={i === active} onClick={close} onMouseMove={() => setActive(i)}>
                <span>{e.label}</span>
                <small>{e.hint}</small>
              </Link>
            </li>
          ))}
        </ul>
        {!entries.length ? (
          <p className="a-cmd-empty" role="status">
            Nothing matches “{q.trim()}”. Try a page name, a client or a title.
          </p>
        ) : null}
        <p className="a-cmd-foot" aria-hidden="true">
          <span>
            <kbd>↑</kbd> <kbd>↓</kbd> to move
          </span>
          <span>
            <kbd>Enter</kbd> to open
          </span>
          <span>
            <kbd>Esc</kbd> to close
          </span>
        </p>
      </dialog>
    </>
  );
}

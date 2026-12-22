"use client";

import { useCallback, useEffect, useRef, useState, type KeyboardEvent, type MouseEvent } from "react";
import { CldImage } from "@/components/ui/cld-image";
import type { ImageRef } from "@/lib/db/schema/content";
import { fmt } from "@/modules/site/strings";
import { defaultsFor, GALLERY_KEYS, type GalleryLabels } from "./labels";
import s from "../shop.module.css";

const DEFAULTS = defaultsFor(GALLERY_KEYS);

/**
 * The product photos: one large photo filling the column, swiped (or stepped with the arrows
 * and thumbnails) through a scroll-snap track, with a count on phones. Any photo opens a zoom
 * view: click or tap toggles 2.5× and the zoomed photo follows the mouse (or a dragging finger);
 * arrow keys move between photos and Escape closes. One photo shows no thumbnails or arrows.
 */
export function ProductGallery({ images, name, labels: L = DEFAULTS }: { images: ImageRef[]; name: string; labels?: GalleryLabels }) {
  const track = useRef<HTMLDivElement>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const press = useRef<{ x: number; y: number } | null>(null);
  const [index, setIndex] = useState(0);
  const [zoomed, setZoomed] = useState(false);
  const [opened, setOpened] = useState(false);
  const [origin, setOrigin] = useState("50% 50%");
  const total = images.length;
  const many = total > 1;
  // The page passes each photo with its alt text already filled in.
  const altOf = (i: number) => images[i]?.alt || name;

  // The track's scroll position is the source of truth (it follows swipes); index mirrors it.
  useEffect(() => {
    const el = track.current;
    if (!el || !many) return;
    let frame = 0;
    const onScroll = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => setIndex(Math.round(el.scrollLeft / Math.max(el.clientWidth, 1))));
    };
    el.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      el.removeEventListener("scroll", onScroll);
      cancelAnimationFrame(frame);
    };
  }, [many]);

  const go = useCallback(
    (i: number) => {
      const next = (i + total) % total;
      setIndex(next);
      const el = track.current;
      if (el) el.scrollTo({ left: next * el.clientWidth, behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
    },
    [total],
  );

  function open(i: number) {
    go(i);
    setZoomed(false);
    setOpened(true);
    dialog.current?.showModal();
  }

  function onStageKey(e: KeyboardEvent) {
    if (!many) return;
    if (e.key === "ArrowRight") {
      e.preventDefault();
      go(index + 1);
    } else if (e.key === "ArrowLeft") {
      e.preventDefault();
      go(index - 1);
    }
  }

  function onZoomKey(e: KeyboardEvent) {
    if (e.key === "ArrowRight" && many) {
      e.preventDefault();
      setZoomed(false);
      go(index + 1);
    } else if (e.key === "ArrowLeft" && many) {
      e.preventDefault();
      setZoomed(false);
      go(index - 1);
    }
  }

  function aim(e: MouseEvent<HTMLElement>) {
    // A keyboard "click" has no position: zoom into the middle.
    if (e.detail === 0 && e.type === "click") return setOrigin("50% 50%");
    const r = e.currentTarget.getBoundingClientRect();
    setOrigin(`${(((e.clientX - r.left) / r.width) * 100).toFixed(1)}% ${(((e.clientY - r.top) / r.height) * 100).toFixed(1)}%`);
  }

  return (
    <div className={s.gallery} role="region" aria-roledescription="carousel" aria-label={fmt(L["shop.gallery.aria"], { name })} onKeyDown={onStageKey}>
      <div className={s.galStage}>
        <div ref={track} className={s.galTrack}>
          {images.map((m, i) => (
            <button
              key={m.path}
              type="button"
              className={s.galSlide}
              onClick={() => open(i)}
              aria-hidden={i !== index || undefined}
              tabIndex={i === index ? 0 : -1}
            >
              <CldImage
                path={m.path}
                alt={altOf(i)}
                width={m.width}
                height={m.height}
                crop="c_fill,ar_4:5,g_auto"
                sizes="(max-width: 699px) 100vw, 55vw"
                priority={i === 0}
              />
              <span className={s.galZoomBadge}>
                <ZoomIcon />
                <span className="sr-only">{fmt(L["shop.gallery.zoom"], { n: i + 1 })}</span>
              </span>
            </button>
          ))}
        </div>
        {many ? <Arrows onPrev={() => go(index - 1)} onNext={() => go(index + 1)} className={s.galArrowStage} labels={L} /> : null}
        {many ? (
          <p className={s.galCount} aria-live="polite">
            {fmt(L["shop.gallery.count"], { n: index + 1, total })}
          </p>
        ) : null}
      </div>
      {many ? (
        <ul className={s.galThumbs}>
          {images.map((m, i) => (
            <li key={m.path}>
              <button
                type="button"
                className={s.galThumb}
                aria-current={i === index || undefined}
                aria-label={fmt(L["shop.gallery.show"], { n: i + 1, total })}
                onClick={() => go(i)}
              >
                <CldImage path={m.path} alt="" width={120} height={150} crop="c_fill,ar_4:5,g_auto" sizes="96px" />
              </button>
            </li>
          ))}
        </ul>
      ) : null}

      <dialog ref={dialog} className={s.zoom} aria-label={fmt(L["shop.gallery.aria"], { name })} onKeyDown={onZoomKey} onClose={() => setZoomed(false)}>
        <p className="sr-only">{L["shop.gallery.zoom_hint"]}</p>
        <div className={s.zoomBar}>
          {many ? <span aria-live="polite">{fmt(L["shop.gallery.count"], { n: index + 1, total })}</span> : <span />}
          <form method="dialog">
            <button type="submit" className={s.zoomClose} aria-label={L["shop.gallery.close"]} autoFocus>
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
                <path d="M6 6l12 12M18 6L6 18" />
              </svg>
            </button>
          </form>
        </div>
        <button
          type="button"
          className={s.zoomStage}
          data-zoomed={zoomed || undefined}
          aria-pressed={zoomed}
          onPointerDown={(e) => {
            press.current = { x: e.clientX, y: e.clientY };
          }}
          onClick={(e) => {
            // A drag to look around the zoomed photo is not a tap to zoom out.
            const p = press.current;
            press.current = null;
            if (zoomed && p && Math.hypot(e.clientX - p.x, e.clientY - p.y) > 8) return;
            aim(e);
            setZoomed((z) => !z);
          }}
          // Zoomed: the photo follows the mouse, or a finger dragged across it.
          onPointerMove={(e) => zoomed && (e.pointerType === "mouse" || e.buttons > 0) && aim(e)}
        >
          {/* Every photo loads (eagerly) once the view first opens, so stepping between them is instant. */}
          {opened
            ? images.map((m, i) => (
                <CldImage
                  key={m.path}
                  path={m.path}
                  alt={altOf(i)}
                  width={m.width}
                  height={m.height}
                  sizes="(max-width: 1100px) 100vw, 1100px"
                  loading="eager"
                  hidden={i !== index}
                  style={i === index ? { transformOrigin: origin } : undefined}
                />
              ))
            : null}
          <span className="sr-only">{fmt(L["shop.gallery.zoom"], { n: index + 1 })}</span>
        </button>
        {many ? (
          <Arrows
            onPrev={() => {
              setZoomed(false);
              go(index - 1);
            }}
            onNext={() => {
              setZoomed(false);
              go(index + 1);
            }}
            className={s.galArrowZoom}
            labels={L}
          />
        ) : null}
      </dialog>
    </div>
  );
}

function Arrows({ onPrev, onNext, className, labels: L }: { onPrev: () => void; onNext: () => void; className: string; labels: GalleryLabels }) {
  return (
    <>
      <button type="button" className={`${s.galArrow} ${className}`} data-dir="prev" onClick={onPrev} aria-label={L["shop.gallery.prev"]}>
        <Chevron dir="left" />
      </button>
      <button type="button" className={`${s.galArrow} ${className}`} data-dir="next" onClick={onNext} aria-label={L["shop.gallery.next"]}>
        <Chevron dir="right" />
      </button>
    </>
  );
}

function Chevron({ dir }: { dir: "left" | "right" }) {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={dir === "left" ? "M15 6l-6 6 6 6" : "M9 6l6 6-6 6"} />
    </svg>
  );
}

function ZoomIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
      <circle cx="11" cy="11" r="6.5" />
      <path d="M16 16l4.5 4.5M11 8.5v5M8.5 11h5" />
    </svg>
  );
}

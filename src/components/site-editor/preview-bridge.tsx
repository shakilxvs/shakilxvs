"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useTransition } from "react";
import { AREA_PREFIX, isEditorMessage, type FrameMessage, type ParentMessage } from "./protocol";

/**
 * Runs only inside the editor's preview frame (/preview/<slug>). It talks to the editor on the
 * same origin with postMessage:
 * - redraws the page (router.refresh keeps the scroll) after each autosave,
 * - outlines the hovered and the chosen section, and tells the editor what was clicked,
 * - lays the theme being edited over the page at once, before it is even saved,
 * - stops links and forms from leaving the preview.
 */
export function PreviewBridge() {
  const router = useRouter();
  const [pending, start] = useTransition();
  const selected = useRef<{ target: string | null; label: string }>({ target: null, label: "" });
  const wasPending = useRef(false);

  useEffect(() => {
    const parent = window.parent;
    if (parent === window) return;
    const send = (m: FrameMessage) => parent.postMessage(m, window.location.origin);

    const style = document.createElement("style");
    style.textContent =
      // Everything shows at once (no scroll reveal), and a pointer on what can be chosen.
      ".rv.rv-wait{opacity:1!important;filter:none!important;transform:none!important}" +
      "#main [data-sx-section]>*,body>header,body footer{cursor:pointer}";
    document.head.appendChild(style);
    const live = document.createElement("style");
    live.id = "sx-live-theme";
    document.head.appendChild(live);

    const layer = document.createElement("div");
    layer.setAttribute("aria-hidden", "true");
    layer.style.cssText = "position:fixed;inset:0;pointer-events:none;z-index:2147483646";
    const hover = document.createElement("div");
    hover.style.cssText = "position:absolute;display:none;outline:2px dashed #7c6ff0;outline-offset:-2px;border-radius:4px";
    const sel = document.createElement("div");
    sel.style.cssText = "position:absolute;display:none;outline:2px solid #4f3fd8;outline-offset:-2px;box-shadow:inset 0 0 0 4px rgba(79,63,216,.14)";
    const chip = document.createElement("span");
    chip.style.cssText =
      "position:absolute;left:-2px;top:-2px;transform:translateY(-100%);background:#4f3fd8;color:#fff;font:600 12px/1 Inter,system-ui,sans-serif;padding:6px 9px;border-radius:6px 6px 0 0;white-space:nowrap";
    sel.appendChild(chip);
    layer.append(hover, sel);
    document.body.appendChild(layer);

    const elementFor = (target: string | null): Element | null => {
      if (!target) return null;
      if (target === `${AREA_PREFIX}header`) return document.querySelector("body > header, header:not(#main header)");
      if (target === `${AREA_PREFIX}footer`) return [...document.querySelectorAll("footer")].find((f) => !f.closest("#main")) ?? null;
      if (target === `${AREA_PREFIX}announcement`) return document.querySelector('[role="region"][aria-label="Announcement"]');
      return document.querySelector(`[data-sx-section="${CSS.escape(target)}"]`);
    };

    /** Box of an element; for the box-less section markers, the union of their children. */
    const boxOf = (el: Element): DOMRect | null => {
      const kids = el.getAttribute("data-sx-section") ? [...el.children] : [el];
      const rects = kids.map((k) => k.getBoundingClientRect()).filter((r) => r.width || r.height);
      if (!rects.length) return null;
      const top = Math.min(...rects.map((r) => r.top));
      const left = Math.min(...rects.map((r) => r.left));
      const bottom = Math.max(...rects.map((r) => r.bottom));
      const right = Math.max(...rects.map((r) => r.right));
      return new DOMRect(left, top, right - left, bottom - top);
    };

    const place = (box: HTMLElement, el: Element | null) => {
      const r = el && boxOf(el);
      if (!r) {
        box.style.display = "none";
        return;
      }
      Object.assign(box.style, { display: "block", top: `${r.top}px`, left: `${r.left}px`, width: `${r.width}px`, height: `${r.height}px` });
    };

    let hovered: Element | null = null;
    const redraw = () => {
      const el = elementFor(selected.current.target);
      place(sel, el);
      chip.textContent = selected.current.label;
      // The label tab sits inside the box when the section touches the top of the frame.
      const r = el && boxOf(el);
      chip.style.transform = r && r.top < 28 ? "translateY(0)" : "translateY(-100%)";
      chip.style.borderRadius = r && r.top < 28 ? "0 0 6px 0" : "6px 6px 0 0";
      place(hover, hovered && hovered !== el ? hovered : null);
    };
    let frame = 0;
    const schedule = () => {
      if (!frame)
        frame = requestAnimationFrame(() => {
          frame = 0;
          redraw();
        });
    };

    const targetOf = (node: EventTarget | null): { target: string; el: Element } | null => {
      const el = node instanceof Element ? node : null;
      if (!el || layer.contains(el)) return null;
      const section = el.closest("[data-sx-section]");
      if (section) return { target: section.getAttribute("data-sx-section")!, el: section };
      const ann = el.closest('[role="region"][aria-label="Announcement"]');
      if (ann) return { target: `${AREA_PREFIX}announcement`, el: ann };
      if (el.closest("#main")) return null;
      const footer = el.closest("footer");
      if (footer) return { target: `${AREA_PREFIX}footer`, el: footer };
      const header = el.closest("header");
      if (header) return { target: `${AREA_PREFIX}header`, el: header };
      return null;
    };

    const onClick = (e: MouseEvent) => {
      // Links and submit buttons do nothing here; the preview is for looking and choosing.
      if ((e.target as Element | null)?.closest?.("a[href], button[type=submit], input[type=submit]")) e.preventDefault();
      const t = targetOf(e.target);
      if (!t) return;
      send({ sx: "pick", target: t.target });
    };
    const onSubmit = (e: Event) => e.preventDefault();
    const onMove = (e: MouseEvent) => {
      const t = targetOf(e.target);
      if ((t?.el ?? null) !== hovered) {
        hovered = t?.el ?? null;
        schedule();
      }
    };
    const onLeave = () => {
      hovered = null;
      schedule();
    };

    const onMessage = (e: MessageEvent) => {
      if (e.origin !== window.location.origin || e.source !== parent || !isEditorMessage(e.data)) return;
      const m = e.data as ParentMessage;
      if (m.sx === "refresh") {
        wasPending.current = true;
        start(() => router.refresh());
      } else if (m.sx === "select") {
        selected.current = { target: m.target, label: m.label };
        redraw();
        const el = elementFor(m.target);
        const r = el && boxOf(el);
        if (m.scroll && r && (r.top < 0 || r.top > window.innerHeight * 0.6)) {
          window.scrollTo({ top: Math.max(0, window.scrollY + r.top - 48), behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
        }
      } else if (m.sx === "theme") {
        live.textContent = m.css;
        schedule();
      } else if (m.sx === "scheme") {
        if (m.value) document.documentElement.setAttribute("data-theme", m.value);
        schedule();
      }
    };

    document.addEventListener("click", onClick, true);
    document.addEventListener("submit", onSubmit, true);
    document.addEventListener("mousemove", onMove, { passive: true });
    document.documentElement.addEventListener("mouseleave", onLeave);
    window.addEventListener("scroll", schedule, { passive: true });
    window.addEventListener("resize", schedule);
    window.addEventListener("message", onMessage);
    const mo = new MutationObserver(schedule);
    mo.observe(document.body, { childList: true, subtree: true });
    send({ sx: "ready" });

    return () => {
      document.removeEventListener("click", onClick, true);
      document.removeEventListener("submit", onSubmit, true);
      document.removeEventListener("mousemove", onMove);
      document.documentElement.removeEventListener("mouseleave", onLeave);
      window.removeEventListener("scroll", schedule);
      window.removeEventListener("resize", schedule);
      window.removeEventListener("message", onMessage);
      mo.disconnect();
      cancelAnimationFrame(frame);
      layer.remove();
      style.remove();
      live.remove();
    };
  }, [router]);

  // Tell the editor when a redraw has landed (its tests and its "Updating…" hint wait on this).
  useEffect(() => {
    if (pending || !wasPending.current) return;
    wasPending.current = false;
    window.parent.postMessage({ sx: "refreshed" } satisfies FrameMessage, window.location.origin);
  }, [pending]);

  return null;
}

"use client";

import { useEffect, type RefObject } from "react";

/** "120 / 300" under a text box; amber from 90%, red at the limit. */
export function CharCount({ length, max, id }: { length: number; max: number; id?: string }) {
  return (
    <span id={id} className="a-count" data-near={length >= max * 0.9 && length < max ? "" : undefined} data-full={length >= max ? "" : undefined}>
      {length.toLocaleString("en-US")} / {max.toLocaleString("en-US")}
    </span>
  );
}

/**
 * Grows a textarea with its text where CSS `field-sizing: content` isn't supported (the kit
 * sets that, with the same cap of 70% of the screen).
 */
export function useAutoGrow(ref: RefObject<HTMLTextAreaElement | null>) {
  useEffect(() => {
    const el = ref.current;
    if (!el || (typeof CSS !== "undefined" && CSS.supports("field-sizing", "content"))) return;
    const fit = () => {
      el.style.height = "auto";
      el.style.height = `${Math.min(el.scrollHeight + 2, Math.round(window.innerHeight * 0.7))}px`;
    };
    fit();
    el.addEventListener("input", fit);
    return () => el.removeEventListener("input", fit);
  }, [ref]);
}

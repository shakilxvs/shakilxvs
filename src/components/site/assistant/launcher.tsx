"use client";

import { lazy, Suspense, useRef, useState } from "react";
import { accentVars } from "@/modules/assistant/accent";
import type { PublicCopy } from "@/modules/assistant/copy";
import s from "./launcher.module.css";

/** The panel (chat, lead form, styles) is a separate chunk, fetched on first hover, focus or tap. */
const loadPanel = () => import("./panel");
const Panel = lazy(loadPanel);

/**
 * Floating assistant button on public pages: the mark alone, named by the admin label (D-022), which also shows as a
 * tooltip on hover or keyboard focus. This is the only assistant code in the initial JS; the mark comes from the server.
 */
export function AssistantLauncher({ mark, keepDays, copy }: { mark: React.ReactNode; keepDays: number; copy: PublicCopy }) {
  const [open, setOpen] = useState(false);
  const [mounted, setMounted] = useState(false);
  const button = useRef<HTMLButtonElement>(null);
  const prefetch = () => void loadPanel();

  return (
    <div className={s.dock} style={accentVars(copy.accent) as React.CSSProperties | undefined}>
      {mounted ? (
        <Suspense fallback={null}>
          <Panel
            open={open}
            mark={mark}
            keepDays={keepDays}
            copy={copy}
            onClose={() => {
              setOpen(false);
              button.current?.focus();
            }}
          />
        </Suspense>
      ) : null}
      <button
        ref={button}
        type="button"
        className={s.launcher}
        aria-label={copy.launcherLabel}
        aria-expanded={open}
        aria-controls="assistant-panel"
        data-open={open || undefined}
        onPointerEnter={prefetch}
        onFocus={prefetch}
        onClick={() => {
          setMounted(true);
          setOpen((o) => !o);
        }}
      >
        <span className={s.mark}>{mark}</span>
        <svg className={s.x} viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
          <path d="M6 6l12 12M18 6L6 18" />
        </svg>
        <span className={s.tip} aria-hidden="true">
          {copy.launcherLabel}
        </span>
      </button>
    </div>
  );
}

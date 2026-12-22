"use client";

import { lazy, Suspense, useRef, useState } from "react";
import { accentVars, type PublicCopy } from "@/modules/assistant/copy";
import s from "./launcher.module.css";

/** The panel (chat, lead form, styles) is a separate chunk, fetched on first hover, focus or tap. */
const loadPanel = () => import("./panel");
const Panel = lazy(loadPanel);

/**
 * Floating assistant button on public pages (label and text from admin, D-022). This is the only assistant code in the
 * initial JS; the mark comes from the server as markup.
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
        <span>{open ? "Close" : copy.launcherLabel}</span>
      </button>
    </div>
  );
}

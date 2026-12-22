"use client";

import { useEffect, useId, useRef, useState, useSyncExternalStore } from "react";
import { THEME_STORAGE_KEY, type ThemeMode } from "@/lib/theme/script";

const MODES: { mode: ThemeMode; label: string; icon: React.ReactNode }[] = [
  {
    mode: "system",
    label: "Match system appearance",
    icon: (
      <>
        <rect x="3" y="4" width="18" height="12" rx="2" />
        <path d="M8 20h8M12 16v4" />
      </>
    ),
  },
  {
    mode: "light",
    label: "Light appearance",
    icon: (
      <>
        <circle cx="12" cy="12" r="4" />
        <path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" />
      </>
    ),
  },
  {
    mode: "dark",
    label: "Dark appearance",
    icon: <path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z" />,
  },
];

const listeners = new Set<() => void>();
const DARK_QUERY = "(prefers-color-scheme: dark)";

function readMode(): ThemeMode {
  const m = document.documentElement.getAttribute("data-mode");
  return m === "light" || m === "dark" ? m : "system";
}

function apply(mode: ThemeMode) {
  const dark = mode === "dark" || (mode === "system" && window.matchMedia(DARK_QUERY).matches);
  const root = document.documentElement;
  root.setAttribute("data-theme", dark ? "dark" : "light");
  root.setAttribute("data-mode", mode);
}

function setMode(mode: ThemeMode) {
  try {
    if (mode === "system") localStorage.removeItem(THEME_STORAGE_KEY);
    else localStorage.setItem(THEME_STORAGE_KEY, mode);
  } catch {
    // Storage can be blocked; the choice still applies to this page view.
  }
  apply(mode);
  listeners.forEach((l) => l());
}

function subscribe(cb: () => void) {
  listeners.add(cb);
  return () => listeners.delete(cb);
}

/**
 * System / light / dark: one button showing the current mode, opening a three-item menu (menu button
 * pattern: arrows, Home/End, Escape). The server renders "system"; the client corrects after hydration.
 */
export type ThemeToggleLabels = {
  group: string;
  system: string;
  light: string;
  dark: string;
};

export function ThemeToggle({ className, labels }: { className?: string; labels?: ThemeToggleLabels }) {
  const mode = useSyncExternalStore(subscribe, readMode, () => "system" as ThemeMode);
  const [open, setOpen] = useState(false);
  const [up, setUp] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const items = useRef<(HTMLButtonElement | null)[]>([]);
  const id = useId();
  const menuId = `${id}-menu`;
  const label = (m: ThemeMode) => labels?.[m] ?? MODES.find((x) => x.mode === m)!.label;
  const group = labels?.group ?? "Appearance";
  const current = MODES.find((m) => m.mode === mode) ?? MODES[0];

  // Follow OS changes while in system mode.
  useEffect(() => {
    if (mode !== "system") return;
    const mq = window.matchMedia(DARK_QUERY);
    const onChange = () => apply("system");
    mq.addEventListener("change", onChange);
    return () => mq.removeEventListener("change", onChange);
  }, [mode]);

  // Close on a click or focus outside.
  useEffect(() => {
    if (!open) return;
    const away = (e: Event) => {
      if (!root.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("pointerdown", away);
    document.addEventListener("focusin", away);
    return () => {
      document.removeEventListener("pointerdown", away);
      document.removeEventListener("focusin", away);
    };
  }, [open]);

  function show(focus: "current" | "first" | "last") {
    // Open upwards when there is no room below (admin sidebar foot, shop footer).
    const r = button.current?.getBoundingClientRect();
    setUp(!!r && window.innerHeight - r.bottom < 170 && r.top > 170);
    setOpen(true);
    const idx = focus === "first" ? 0 : focus === "last" ? MODES.length - 1 : MODES.indexOf(current);
    requestAnimationFrame(() => items.current[idx]?.focus());
  }

  function close(refocus = true) {
    setOpen(false);
    if (refocus) button.current?.focus();
  }

  function onButtonKey(e: React.KeyboardEvent) {
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      show(e.key === "ArrowDown" ? "current" : "last");
    }
  }

  function onMenuKey(e: React.KeyboardEvent) {
    const at = items.current.findIndex((el) => el === document.activeElement);
    const go = (i: number) => items.current[(i + MODES.length) % MODES.length]?.focus();
    if (e.key === "ArrowDown") go(at + 1);
    else if (e.key === "ArrowUp") go(at - 1);
    else if (e.key === "Home") go(0);
    else if (e.key === "End") go(MODES.length - 1);
    else if (e.key === "Escape") close();
    else if (e.key === "Tab") return setOpen(false);
    else return;
    e.preventDefault();
  }

  return (
    <div ref={root} className={`relative inline-flex ${className ?? ""}`}>
      <button
        ref={button}
        type="button"
        aria-label={`${group}: ${label(mode)}`}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={open ? menuId : undefined}
        data-theme-button={mode}
        onClick={() => (open ? close(false) : show("current"))}
        onKeyDown={onButtonKey}
        className="inline-flex size-11 flex-none cursor-pointer items-center justify-center rounded-[10px] border-0 bg-transparent text-[var(--hd-ink2,var(--ink2))] shadow-[inset_0_0_0_1.5px_var(--rim,var(--line))] transition-colors hover:text-[var(--hd-ink,var(--ink))] aria-expanded:bg-ink aria-expanded:text-bg"
      >
        <Icon>{current.icon}</Icon>
      </button>
      {open ? (
        <div
          id={menuId}
          role="menu"
          aria-label={group}
          onKeyDown={onMenuKey}
          className={`theme-menu absolute right-0 z-50 flex w-max min-w-[220px] flex-col gap-0.5 rounded-[12px] bg-surface p-1.5 shadow-[0_14px_36px_-10px_rgb(23_19_61/0.28),0_0_0_1px_var(--line)] ${
            up ? "bottom-[calc(100%+8px)] origin-bottom-right" : "top-[calc(100%+8px)] origin-top-right"
          }`}
        >
          {MODES.map((m, i) => (
            <button
              key={m.mode}
              ref={(el) => {
                items.current[i] = el;
              }}
              type="button"
              role="menuitemradio"
              aria-checked={mode === m.mode}
              tabIndex={-1}
              data-mode-option={m.mode}
              onClick={() => {
                setMode(m.mode);
                close();
              }}
              className="flex min-h-11 cursor-pointer items-center gap-3 rounded-[8px] border-0 bg-transparent px-3 text-left font-sans text-[15px] font-semibold text-ink2 outline-none hover:bg-bg2 hover:text-ink focus-visible:bg-bg2 focus-visible:text-ink focus-visible:shadow-[inset_0_0_0_2px_var(--accent)] aria-checked:text-ink"
            >
              <Icon>{m.icon}</Icon>
              <span className="flex-1">{label(m.mode)}</span>
              <svg
                width="16"
                height="16"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.4"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
                className={mode === m.mode ? "text-accent" : "invisible"}
              >
                <path d="M5 12.5l4.5 4.5L19 7.5" />
              </svg>
            </button>
          ))}
        </div>
      ) : null}
    </div>
  );
}

function Icon({ children }: { children: React.ReactNode }) {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true" className="flex-none">
      {children}
    </svg>
  );
}

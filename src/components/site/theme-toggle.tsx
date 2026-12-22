"use client";

import { useEffect, useSyncExternalStore } from "react";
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

/** System / light / dark switch. The server renders "system"; the client corrects after hydration. */
export type ThemeToggleLabels = {
  group: string;
  system: string;
  light: string;
  dark: string;
};

export function ThemeToggle({ className, labels }: { className?: string; labels?: ThemeToggleLabels }) {
  const mode = useSyncExternalStore(subscribe, readMode, () => "system" as ThemeMode);

  // Follow OS changes while in system mode.
  useEffect(() => {
    if (mode !== "system") return;
    const mq = window.matchMedia(DARK_QUERY);
    const onChange = () => apply("system");
    mq.addEventListener("change", onChange);
    return () => mq.removeEventListener("change", onChange);
  }, [mode]);

  return (
    <div
      role="group"
      aria-label={labels?.group ?? "Appearance"}
      className={`flex gap-0.5 rounded-full p-[3px] shadow-[inset_0_0_0_1.5px_var(--line)] ${className ?? ""}`}
    >
      {MODES.map((m) => {
        const label = labels?.[m.mode] ?? m.label;
        return (
          <button
            key={m.mode}
            type="button"
            data-mode-option={m.mode}
            aria-pressed={mode === m.mode}
            aria-label={label}
            title={label}
            onClick={() => setMode(m.mode)}
            className="inline-flex size-[38px] cursor-pointer items-center justify-center rounded-full border-0 bg-transparent text-ink2 transition-colors hover:text-ink aria-pressed:bg-ink aria-pressed:text-bg max-[560px]:size-[34px]"
          >
            <svg
              width="17"
              height="17"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.8"
              aria-hidden="true"
            >
              {m.icon}
            </svg>
          </button>
        );
      })}
    </div>
  );
}

"use client";

import { useEffect, useState } from "react";

/** Copies `text` and says so for two seconds, out loud for screen readers too. */
export function CopyButton({ text, label, className }: { text: string; label: string; className?: string }) {
  const [state, setState] = useState<"idle" | "done" | "failed">("idle");
  useEffect(() => {
    if (state === "idle") return;
    const t = setTimeout(() => setState("idle"), 2000);
    return () => clearTimeout(t);
  }, [state]);
  return (
    <button
      type="button"
      className={className ?? "btn bs min-h-10 px-4 text-[14px]"}
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(text);
          setState("done");
        } catch {
          setState("failed");
        }
      }}
    >
      <span aria-live="polite">{state === "done" ? "Copied" : state === "failed" ? "Select and copy it" : label}</span>
    </button>
  );
}

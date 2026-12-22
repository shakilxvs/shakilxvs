"use client";

import { useEffect } from "react";

/**
 * Counts a page view and link clicks for the member's stats. Sends only the username, what
 * happened and which link: no cookie, no id, nothing stored in the browser.
 */
export function Beacon({ username }: { username: string }) {
  useEffect(() => {
    const send = (body: Record<string, string>) => {
      const data = JSON.stringify({ u: username, ...body });
      if (!navigator.sendBeacon?.("/api/portfolio/hit", new Blob([data], { type: "application/json" }))) {
        void fetch("/api/portfolio/hit", { method: "POST", body: data, headers: { "Content-Type": "application/json" }, keepalive: true }).catch(() => {});
      }
    };
    send({ k: "v" });
    const onClick = (e: MouseEvent) => {
      const a = (e.target as Element | null)?.closest?.("a[data-pl]");
      const t = a?.getAttribute("data-pl");
      if (t) send({ k: "c", t });
    };
    document.addEventListener("click", onClick, { capture: true });
    return () => document.removeEventListener("click", onClick, { capture: true });
  }, [username]);
  return null;
}

"use client";

import { useId, useState } from "react";
import type { MediaItem } from "@/modules/media/actions";
import { CLOUD_NAME } from "@/lib/cloudinary-cloud";
import { addPasted } from "../media-client";
import { Icon } from "./icons";

/** "Import from a Cloudinary link", tucked into a disclosure under the drop zone. */
export function LinkImport({ cloud = CLOUD_NAME, defaultOpen = false, onAdded }: { cloud?: string; defaultOpen?: boolean; onAdded: (item: MediaItem) => void }) {
  const id = useId();
  const [url, setUrl] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ tone: "ok" | "error"; text: string } | null>(null);

  const add = async () => {
    if (!url.trim() || busy) return;
    setBusy(true);
    setMsg(null);
    try {
      const item = await addPasted(url);
      setUrl("");
      setMsg({ tone: "ok", text: "Imported. It's first in the library." });
      onAdded(item);
    } catch (e) {
      setMsg({ tone: "error", text: (e as Error).message || "Could not import that link." });
    } finally {
      setBusy(false);
    }
  };

  return (
    <details className="mz-import" open={defaultOpen || undefined}>
      <summary>
        <Icon name="chevron" size={16} />
        Import from a Cloudinary link
      </summary>
      <div className="mz-import-b">
        <div className="mz-import-row">
          <label htmlFor={id} className="mz-import-l">
            Cloudinary link
          </label>
          <input
            id={id}
            className="input"
            type="url"
            inputMode="url"
            autoComplete="off"
            spellCheck={false}
            value={url}
            onChange={(e) => setUrl(e.target.value)}
            onKeyDown={(e) => {
              // Enter imports; it must never submit a surrounding editor form.
              if (e.key === "Enter") {
                e.preventDefault();
                void add();
              }
            }}
            placeholder={`https://res.cloudinary.com/${cloud}/image/upload/v123/folder/file.jpg`}
            aria-describedby={`${id}-msg`}
          />
          <button type="button" className="btn bs a-btn a-btn-sm" disabled={busy || !url.trim()} onClick={() => void add()}>
            {busy ? "Importing…" : "Import"}
          </button>
        </div>
        <p id={`${id}-msg`} role="status" className={msg?.tone === "error" ? "mz-import-msg a-err" : "mz-import-msg"}>
          {msg?.text ?? `Paste a link to a file already in the ${cloud} Cloudinary account.`}
        </p>
      </div>
    </details>
  );
}

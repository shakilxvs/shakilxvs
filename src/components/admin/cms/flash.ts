import { useEffect, useState } from "react";

/**
 * Keeps an editor's last result message across the remount that follows a save, reset or restore
 * (the editor is keyed by its latest revision, so router.refresh() mounts a fresh copy).
 */
const flashes = new Map<string, unknown>();

export function setFlash(id: string, value: unknown) {
  flashes.set(id, value);
}

/**
 * State seeded from the message saved for `id`. The message is cleared only once the new copy has
 * mounted: a render React throws away (a transition restarted under load) must not use it up.
 */
export function useFlash<T>(id: string) {
  const state = useState<T | null>(() => (flashes.get(id) as T | undefined) ?? null);
  useEffect(() => {
    flashes.delete(id);
  }, [id]);
  return state;
}

/**
 * Keeps an editor's last result message across the remount that follows a save, reset or restore
 * (the editors are keyed by their latest revision, so router.refresh() mounts a fresh copy).
 */
const flashes = new Map<string, unknown>();

export function setFlash(id: string, value: unknown) {
  flashes.set(id, value);
}

/** Reads and clears the message saved for `id`; use it as a useState initialiser. */
export function takeFlash<T>(id: string): T | null {
  const v = flashes.get(id) as T | undefined;
  flashes.delete(id);
  return v ?? null;
}

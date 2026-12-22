/**
 * Messages between the site editor (/admin/editor) and its preview frame (/preview/<slug>).
 * Same origin only; both sides also check the sender's window. Pure module.
 */

/** Non-section targets in the preview: "area:header", "area:footer", "area:announcement". */
export const AREA_PREFIX = "area:";

export type ParentMessage =
  // "Are you there?": the frame answers with "ready". The frame also says "ready" once on its own
  // when it starts, but that can land before the editor is listening, so the editor asks too.
  | { sx: "hello" }
  | { sx: "refresh" }
  | { sx: "select"; target: string | null; label: string; scroll: boolean }
  | { sx: "theme"; css: string }
  | { sx: "scheme"; value: "light" | "dark" | null };

export type FrameMessage = { sx: "ready" } | { sx: "refreshed" } | { sx: "pick"; target: string };

export function isEditorMessage(data: unknown): data is { sx: string } {
  return typeof data === "object" && data !== null && typeof (data as { sx?: unknown }).sx === "string";
}

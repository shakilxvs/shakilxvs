import { AdminIcon } from "../icon";
import type { MediaItem } from "@/modules/media/actions";

/** Stroke paths (24x24) used across the media library. */
export const ICONS = {
  upload: "M12 15V4m0 0L7.5 8.5M12 4l4.5 4.5M4 15v3a2 2 0 002 2h12a2 2 0 002-2v-3",
  close: "M6 6l12 12M18 6L6 18",
  check: "M5 12.5l4.5 4.5L19 7.5",
  search: "M11 18a7 7 0 100-14 7 7 0 000 14zm9 2l-4.35-4.35",
  chevron: "M9 6l6 6-6 6",
  retry: "M20 11a8 8 0 00-14.7-4.4M4 4v4h4M4 13a8 8 0 0014.7 4.4M20 20v-4h-4",
  link: "M10 14a4 4 0 005.66 0l3-3a4 4 0 00-5.66-5.66l-1 1M14 10a4 4 0 00-5.66 0l-3 3a4 4 0 005.66 5.66l1-1",
  trash: "M4 7h16M10 11v6M14 11v6M6 7l1 12a2 2 0 002 2h6a2 2 0 002-2l1-12M9 7V4h6v3",
  open: "M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 01-1 1H5a1 1 0 01-1-1V7a1 1 0 011-1h5",
  video: "M4 6h10a2 2 0 012 2v8a2 2 0 01-2 2H4a2 2 0 01-2-2V8a2 2 0 012-2zm12 4.5l6-3.5v10l-6-3.5",
  audio: "M9 18V5l12-2v13M9 18a3 3 0 11-6 0 3 3 0 016 0zm12-2a3 3 0 11-6 0 3 3 0 016 0z",
  file: "M14 3H7a2 2 0 00-2 2v14a2 2 0 002 2h10a2 2 0 002-2V8l-5-5zm0 0v5h5",
  image: "M5 4h14a1 1 0 011 1v14a1 1 0 01-1 1H5a1 1 0 01-1-1V5a1 1 0 011-1zm-1 12l5-5 4 4 2-2 5 5M15.5 9.5a1.5 1.5 0 100-3 1.5 1.5 0 000 3z",
  lock: "M7 11V8a5 5 0 0110 0v3M6 11h12a1 1 0 011 1v8a1 1 0 01-1 1H6a1 1 0 01-1-1v-8a1 1 0 011-1z",
} as const;

export function Icon({ name, size = 18 }: { name: keyof typeof ICONS; size?: number }) {
  return <AdminIcon d={ICONS[name]} size={size} />;
}

const KIND_ICON: Record<MediaItem["kind"], keyof typeof ICONS> = { image: "image", video: "video", audio: "audio", raw: "file" };
export const KIND_LABEL: Record<MediaItem["kind"], string> = { image: "Image", video: "Video", audio: "Audio", raw: "File" };

/** Stand-in for a thumbnail: video, audio and other files show their type. */
export function KindIcon({ kind, size = 26 }: { kind: MediaItem["kind"]; size?: number }) {
  return (
    <span className="mz-kind" data-kind={kind}>
      <AdminIcon d={ICONS[KIND_ICON[kind]]} size={size} />
      <span className="mz-kind-l">{KIND_LABEL[kind]}</span>
    </span>
  );
}

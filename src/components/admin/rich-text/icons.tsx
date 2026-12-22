/** Toolbar icons: 18px, 1.6 stroke, currentColor. Decorative (buttons carry the label). */

const PATHS = {
  text: "M5 6V5h14v1M12 5v14M9 19h6",
  h2: "M4 6v12M12 6v12M4 12h8M15.5 10.2a2.3 2.3 0 0 1 4.2 1.3c0 1.9-4.5 3.8-4.5 6.5h4.8",
  h3: "M4 6v12M12 6v12M4 12h8M15.5 9.5h4l-2.2 3a2.4 2.4 0 1 1-1.9 3.9",
  h4: "M4 6v12M12 6v12M4 12h8M18.5 18v-8.5l-3.6 5.8h5",
  bold: "M7 5h6a3.5 3.5 0 0 1 0 7H7zM7 12h7a3.5 3.5 0 0 1 0 7H7z",
  italic: "M10 5h8M6 19h8M14 5l-4 14",
  underline: "M7 5v6a5 5 0 0 0 10 0V5M5 20h14",
  strike: "M5 12h14M16.5 7.5C16 6 14.4 5 12 5 9.2 5 7.5 6.4 7.5 8.3c0 1.4.9 2.4 2.6 3M8 16.5c.6 1.6 2.3 2.5 4.3 2.5 2.8 0 4.4-1.4 4.4-3.3 0-.7-.2-1.3-.6-1.8",
  code: "M9 8l-4 4 4 4M15 8l4 4-4 4",
  link: "M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1",
  unlink: "M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1M4 4l16 16",
  bullet: "M10 6h10M10 12h10M10 18h10M5 6h.01M5 12h.01M5 18h.01",
  ordered: "M10 6h10M10 12h10M10 18h10M4.5 5l1-.5V9M4 14.2a1.2 1.2 0 0 1 2.2.6c0 .9-2.2 1.6-2.2 3.2h2.3",
  quote: "M6 9h4v4c0 2.5-1.5 4-4 4M14 9h4v4c0 2.5-1.5 4-4 4M6 9a2 2 0 0 1 2-2M14 9a2 2 0 0 1 2-2",
  divider: "M4 12h16M8 7h8M8 17h8",
  image: "M4 6a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2zM4 16l4.5-4.5a2 2 0 0 1 2.8 0L18 18M14 13l1.5-1.5a2 2 0 0 1 2.8 0L20 13M9.5 8.5h.01",
  table: "M4 6a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2zM4 10h16M4 15h16M10 10v10",
  alignLeft: "M4 6h16M4 10h10M4 14h16M4 18h10",
  alignCenter: "M4 6h16M7 10h10M4 14h16M7 18h10",
  alignRight: "M4 6h16M10 10h10M4 14h16M10 18h10",
  color: "M6 16l6-12 6 12M8.2 11.5h7.6",
  undo: "M9 7L5 11l4 4M5 11h9a5 5 0 0 1 0 10h-2",
  redo: "M15 7l4 4-4 4M19 11h-9a5 5 0 0 0 0 10h2",
  chevron: "M8 10l4 4 4-4",
  rowAdd: "M4 5h16v6H4zM12 15v6M9 18h6",
  colAdd: "M5 4h6v16H5zM15 12h6M18 9v6",
  rowDel: "M4 5h16v6H4zM9 18h6",
  colDel: "M5 4h6v16H5zM15 12h6",
  trash: "M5 7h14M10 11v6M14 11v6M6 7l1 12a2 2 0 0 0 2 2h6a2 2 0 0 0 2-2l1-12M9 7V5a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2",
  check: "M5 12.5l4.5 4.5L19 7.5",
  alt: "M4 7V5h16v2M12 5v14M9 19h6",
} as const;

export type IconName = keyof typeof PATHS;

export function Icon({ name, size = 18 }: { name: IconName; size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
      <path d={PATHS[name]} />
    </svg>
  );
}

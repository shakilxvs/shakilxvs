/** Up/down buttons for manual ordering. `move` is a bound server action (id, dir). */
export function Reorder({
  label,
  first,
  last,
  move,
}: {
  label: string;
  first: boolean;
  last: boolean;
  move: (dir: "up" | "down") => Promise<void>;
}) {
  return (
    <span style={{ display: "inline-flex", gap: 2 }}>
      <form action={move.bind(null, "up")}>
        <button type="submit" className="a-icon-btn" disabled={first} aria-label={`Move ${label} up`}>
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
            <path d="M6 15l6-6 6 6" />
          </svg>
        </button>
      </form>
      <form action={move.bind(null, "down")}>
        <button type="submit" className="a-icon-btn" disabled={last} aria-label={`Move ${label} down`}>
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
            <path d="M6 9l6 6 6-6" />
          </svg>
        </button>
      </form>
    </span>
  );
}

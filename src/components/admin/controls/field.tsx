/**
 * A label and one control, for forms outside the editor kit (list filters, small inline forms).
 * Unlike wrapping the control in a <label>, a popover inside it (select list, calendar) can be
 * clicked without the label re-activating the control.
 */
export function Field({ id, label, hint, children, style, className }: { id: string; label: React.ReactNode; hint?: React.ReactNode; children: React.ReactNode; style?: React.CSSProperties; className?: string }) {
  return (
    <div className={`field${className ? ` ${className}` : ""}`} style={style}>
      <label htmlFor={id}>{label}</label>
      {children}
      {hint ? (
        <span id={`${id}-hint`} className="a-hint">
          {hint}
        </span>
      ) : null}
    </div>
  );
}

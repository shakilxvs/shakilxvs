/**
 * One pattern for a card's actions: the everyday actions in a single row that wraps cleanly, and
 * the destructive ones apart, below a hairline, in the danger style (each still asks first).
 *
 *   <ActionGroup danger={<DeleteButton …/>}>
 *     <Link className="btn bs a-btn a-btn-sm">View the role page</Link>
 *     <SubmitButton …>Archive</SubmitButton>
 *   </ActionGroup>
 */
export function ActionGroup({
  children,
  danger,
  note,
  label = "Actions",
  stack,
}: {
  children?: React.ReactNode;
  danger?: React.ReactNode;
  /** A line under the actions (e.g. "To delete, unpublish it first."). */
  note?: React.ReactNode;
  label?: string;
  /** Full-width buttons in one column (a narrow side panel's main actions). */
  stack?: boolean;
}) {
  return (
    <div className="a-actions" role="group" aria-label={label}>
      {children ? (
        <div className="a-actions-row" data-stack={stack || undefined}>
          {children}
        </div>
      ) : null}
      {danger ? <div className="a-actions-danger">{danger}</div> : null}
      {note ? <p className="a-hint a-actions-note">{note}</p> : null}
    </div>
  );
}

/** Result of a public form server action, consumed by useActionState on the client. */
export type FormState = {
  status: "idle" | "success" | "error";
  /** Message for the whole form (shown in a live region). */
  message?: string;
  /** Per-field errors, keyed by field name. */
  fieldErrors?: Record<string, string>;
  /** Short reference shown on the success screen. Not personal data. */
  ref?: string;
};

export const INITIAL_FORM_STATE: FormState = { status: "idle" };

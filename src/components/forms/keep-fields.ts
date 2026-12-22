"use client";

import { startTransition, type FormEvent } from "react";

/**
 * onSubmit handler that dispatches a useActionState action by hand. A form with
 * `action={formAction}` is reset by React after every submit, so a reply asking for one fix
 * (a missed checkbox, a typo in the email) would also wipe everything the person typed.
 */
export function keepFieldsSubmit(formAction: (data: FormData) => void, pending: boolean) {
  return (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (pending) return;
    const data = new FormData(e.currentTarget);
    startTransition(() => formAction(data));
  };
}

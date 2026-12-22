"use client";

/**
 * Styled replacement for `window.confirm`: a modal `alertdialog` with a clear verb on the
 * confirming button. Resolves true only when that button is pressed (Escape and Cancel give false).
 *
 *   if (await confirmDialog("Delete this role for good? This can't be undone.")) …
 *
 * A plain question is split into a title (first sentence) and a body (the rest). The button label
 * is the question's verb ("Delete", "Archive") unless `confirmLabel` is given. Destructive verbs get
 * the danger style and start focus on Cancel.
 */
export type ConfirmOptions = {
  title: string;
  body?: string;
  confirmLabel?: string;
  cancelLabel?: string;
  tone?: "danger" | "default";
};

// Verbs that destroy or can't be quietly undone. Archive, close and unpublish are reversible.
const DANGER = /^(delete|remove|cancel|void|revoke|suppress|reject|discard|reset|erase|disconnect|clear|refund|decline|deactivate|suspend|turn off)\b/i;

export function parseConfirm(input: string | ConfirmOptions): Required<Omit<ConfirmOptions, "body">> & { body: string } {
  if (typeof input !== "string") {
    const verb = input.confirmLabel ?? "Continue";
    return { body: "", cancelLabel: "Cancel", tone: DANGER.test(verb) ? "danger" : "default", ...input, confirmLabel: verb };
  }
  const text = input.trim();
  const m = text.match(/^(.+?[?.!])\s+([\s\S]+)$/);
  const title = (m ? m[1] : text).trim();
  const body = (m ? m[2] : "").trim();
  const first = title.match(/^(turn off|[A-Za-z]+)/)?.[1] ?? "";
  // Only a question that opens with a verb names its own button ("Archive this role?").
  const isVerb = title.endsWith("?") && !/^(are|is|do|does|did|can|could|should|would|will|really|sure|this|that|these|the|you|no|yes|ok)$/i.test(first);
  const confirmLabel = isVerb && first ? first[0].toUpperCase() + first.slice(1).toLowerCase() : "Continue";
  return { title, body, confirmLabel, cancelLabel: "Cancel", tone: DANGER.test(first) ? "danger" : "default" };
}

let seq = 0;

export function confirmDialog(input: string | ConfirmOptions): Promise<boolean> {
  if (typeof document === "undefined") return Promise.resolve(false);
  const o = parseConfirm(input);
  const id = `a-confirm-${++seq}`;
  return new Promise((resolve) => {
    const d = document.createElement("dialog");
    d.className = "a-dialog a-confirm";
    d.setAttribute("role", "alertdialog");
    d.setAttribute("aria-modal", "true");
    d.setAttribute("aria-labelledby", `${id}-t`);
    if (o.body) d.setAttribute("aria-describedby", `${id}-b`);
    d.dataset.tone = o.tone;

    const box = document.createElement("div");
    box.className = "a-confirm-b";
    const icon = document.createElement("span");
    icon.className = "a-confirm-i";
    icon.setAttribute("aria-hidden", "true");
    icon.innerHTML =
      o.tone === "danger"
        ? '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 9v4M12 17h.01M10.3 3.9 2 18a2 2 0 0 0 1.7 3h16.6a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z"/></svg>'
        : '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="M12 8h.01M11 12h1v4h1"/></svg>';
    const text = document.createElement("div");
    const h = document.createElement("h2");
    h.id = `${id}-t`;
    h.textContent = o.title;
    text.append(h);
    if (o.body) {
      const p = document.createElement("p");
      p.id = `${id}-b`;
      p.textContent = o.body;
      text.append(p);
    }
    box.append(icon, text);

    const foot = document.createElement("form");
    foot.method = "dialog";
    foot.className = "a-confirm-f";
    const cancel = document.createElement("button");
    cancel.type = "submit";
    cancel.value = "cancel";
    cancel.className = "btn bs a-btn";
    cancel.textContent = o.cancelLabel;
    const ok = document.createElement("button");
    ok.type = "submit";
    ok.value = "ok";
    ok.className = `btn a-btn ${o.tone === "danger" ? "a-btn-danger" : "bp"}`;
    ok.dataset.confirmOk = "";
    ok.textContent = o.confirmLabel;
    foot.append(cancel, ok);

    d.append(box, foot);
    d.addEventListener("click", (e) => {
      // A click on the backdrop (the dialog element itself, outside its box) cancels.
      if (e.target === d) d.close("cancel");
    });
    d.addEventListener("close", () => {
      resolve(d.returnValue === "ok");
      d.remove();
    });
    // Inside the admin shell so its theme variables and fonts apply.
    (document.querySelector(".a-shell") ?? document.body).append(d);
    d.showModal();
    (o.tone === "danger" ? cancel : ok).focus();
  });
}

/**
 * onClick for a submit button that must be confirmed first: stops the submit, asks, then re-clicks
 * the same button (so its name/value intent and `form` attribute still apply).
 */
export function confirmThenSubmit(message: string | ConfirmOptions) {
  return (e: React.MouseEvent<HTMLButtonElement>) => {
    const btn = e.currentTarget;
    if (btn.dataset.confirmed) {
      delete btn.dataset.confirmed;
      return;
    }
    e.preventDefault();
    void confirmDialog(message).then((yes) => {
      if (!yes) return;
      btn.dataset.confirmed = "1";
      btn.click();
    });
  };
}

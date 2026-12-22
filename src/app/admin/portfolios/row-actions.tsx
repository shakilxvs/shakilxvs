"use client";

import { useActionState } from "react";
import { IDLE, type ActionState } from "@/modules/admin/state";

type Action = (prev: ActionState, fd: FormData) => Promise<ActionState>;

function Msg({ state }: { state: ActionState }) {
  if (state.status === "idle") return null;
  return (
    <p className="a-sub" role={state.status === "error" ? "alert" : "status"} style={{ color: state.status === "error" ? "var(--danger)" : undefined, margin: "6px 0 0" }}>
      {state.message}
    </p>
  );
}

/** Moderation for one portfolio row: rename, and turn off (with a reason) or back on. */
export function RowActions({ username, disabled, rename, disable, enable }: { username: string; disabled: boolean; rename: Action; disable: Action; enable: Action }) {
  const [rs, renameAction, renaming] = useActionState(rename, IDLE);
  const [ds, toggleAction, toggling] = useActionState(disabled ? enable : disable, IDLE);
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 10, minWidth: 260 }}>
      <form action={renameAction} aria-label={`Rename ${username}`} style={{ display: "flex", gap: 6 }}>
        <input className="input" name="username" defaultValue={username} aria-label={`New username for ${username}`} maxLength={30} style={{ minWidth: 0, flex: 1 }} />
        <button className="btn bs a-btn" disabled={renaming}>
          Rename
        </button>
      </form>
      <Msg state={rs} />
      <form action={toggleAction} aria-label={`${disabled ? "Turn on" : "Turn off"} ${username}`} style={{ display: "flex", gap: 6 }}>
        {disabled ? null : <input className="input" name="reason" placeholder="Reason (shown to the member)" aria-label={`Reason for turning off ${username}`} maxLength={200} style={{ minWidth: 0, flex: 1 }} />}
        <button className="btn bs a-btn" disabled={toggling}>
          {disabled ? "Turn back on" : "Turn off"}
        </button>
      </form>
      <Msg state={ds} />
    </div>
  );
}

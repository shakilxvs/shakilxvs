"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { slugify } from "@/lib/markdown";
import { createPage } from "@/modules/site/admin-actions";

export function NewPageForm() {
  const router = useRouter();
  const [title, setTitle] = useState("");
  const [slug, setSlug] = useState("");
  const [touched, setTouched] = useState(false);
  const [msg, setMsg] = useState("");
  const [pending, start] = useTransition();
  return (
    <form
      className="a-fields"
      onSubmit={(e) => {
        e.preventDefault();
        start(async () => {
          const r = await createPage({ title, slug });
          if (r.status === "ok" && r.redirectTo) router.push(r.redirectTo);
          else if (r.status === "error") setMsg(r.message);
        });
      }}
    >
      <div className="a-row2">
        <label className="field">
          Title
          <input
            className="input"
            name="title"
            required
            maxLength={160}
            value={title}
            onChange={(e) => {
              setTitle(e.target.value);
              if (!touched) setSlug(slugify(e.target.value));
            }}
          />
        </label>
        <label className="field">
          Address
          <span className="a-hint">shakilxvs.com/{slug || "…"}</span>
          <input
            className="input"
            name="slug"
            required
            maxLength={60}
            value={slug}
            onChange={(e) => {
              setTouched(true);
              setSlug(e.target.value.toLowerCase());
            }}
          />
        </label>
      </div>
      {msg ? (
        <p role="alert" className="a-err">
          {msg}
        </p>
      ) : null}
      <button type="submit" className="btn bp a-btn" disabled={pending || !title || !slug} style={{ alignSelf: "flex-start" }}>
        {pending ? "Creating…" : "Create page"}
      </button>
    </form>
  );
}

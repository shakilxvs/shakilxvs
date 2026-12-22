"use client";

import { useActionState, useEffect, useRef, useState } from "react";
import type { PendingProfile } from "@/lib/db/schema";
import { CLOUD_BASE } from "@/lib/cloudinary-cloud";
import { ProfileExtrasFields, type WorkOption } from "@/components/people/profile-extras-fields";
import { IDLE, type ActionState } from "@/modules/admin/state";
import { saveMyProfile } from "@/modules/people/hub-actions";

const CLOUD = CLOUD_BASE;
const MAX_PHOTO = 5 * 1024 * 1024;

async function isImage(file: File) {
  const b = new Uint8Array(await file.slice(0, 12).arrayBuffer());
  const hex = Array.from(b, (x) => x.toString(16).padStart(2, "0")).join("");
  const ascii = String.fromCharCode(...b);
  return hex.startsWith("ffd8ff") || hex.startsWith("89504e47") || (ascii.startsWith("RIFF") && ascii.slice(8, 12) === "WEBP");
}

function Err({ id, msg }: { id: string; msg?: string }) {
  return msg ? (
    <p id={id} className="hb-err">
      {msg}
    </p>
  ) : null;
}

function PhotoField({ initial, uploads, error }: { initial: PendingProfile["photo"]; uploads: boolean; error?: string }) {
  const [value, setValue] = useState("keep");
  const [preview, setPreview] = useState(initial?.path ? `${CLOUD}/c_fill,g_face,w_192,h_192,f_auto,q_auto/${initial.path}` : "");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);

  async function onFile(file: File | undefined) {
    if (!file) return;
    setMsg(null);
    if (!/^image\/(jpeg|png|webp)$/.test(file.type) || !(await isImage(file))) return setMsg("Use a JPG, PNG or WebP image.");
    if (file.size > MAX_PHOTO) return setMsg("Photos can be up to 5 MB.");
    setBusy(true);
    try {
      const sig = await fetch("/api/hub/photo/sign", { method: "POST" });
      const signed = (await sig.json()) as { uploadUrl?: string; fields?: Record<string, string>; error?: string };
      if (!sig.ok || !signed.uploadUrl || !signed.fields) throw new Error(signed.error ?? "Could not start the upload.");
      const body = new FormData();
      for (const [k, v] of Object.entries(signed.fields)) body.set(k, String(v));
      body.set("file", file);
      const res = await fetch(signed.uploadUrl, { method: "POST", body });
      if (!res.ok) throw new Error("The upload was refused. Try another image.");
      const r = (await res.json()) as { public_id: string; version: number; signature: string; secure_url: string; width: number; height: number };
      setValue(JSON.stringify({ publicId: r.public_id, version: r.version, signature: r.signature, secureUrl: r.secure_url, width: r.width, height: r.height }));
      setPreview(URL.createObjectURL(file));
      setMsg("Uploaded. Save to keep it.");
    } catch (e) {
      setMsg((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <fieldset className="field" style={{ border: 0, padding: 0, margin: 0 }}>
      <legend style={{ padding: 0, marginBottom: 8 }}>Photo</legend>
      <input type="hidden" name="photo" value={value} />
      <div className="hb-photo">
        {/* A local preview (blob: URL) or a small Cloudinary crop; next/image adds nothing here. */}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        {preview && value !== "remove" ? <img src={preview} alt="" /> : <span className="hb-ph" aria-hidden="true" />}
        <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
          {uploads ? (
            <label className="btn bs" style={{ cursor: "pointer" }}>
              {busy ? "Uploading…" : "Upload a photo"}
              <input type="file" accept="image/jpeg,image/png,image/webp" style={{ position: "absolute", width: 1, height: 1, opacity: 0 }} disabled={busy} onChange={(e) => onFile(e.target.files?.[0])} />
            </label>
          ) : (
            <span className="hb-hint">Photo uploads aren&rsquo;t available right now.</span>
          )}
          {preview && value !== "remove" ? (
            <button type="button" className="btn bs" onClick={() => setValue("remove")}>
              Remove photo
            </button>
          ) : null}
          <span className="hb-hint" role="status">
            {msg ?? "Square works best. JPG, PNG or WebP, up to 5 MB."}
          </span>
        </div>
      </div>
      <label className="field" style={{ marginTop: 12 }}>
        Photo description (alt text)
        <input className="input" name="photoAlt" defaultValue={initial?.alt ?? ""} maxLength={300} />
      </label>
      <Err id="photo-err" msg={error} />
    </fieldset>
  );
}

export function ProfileForm({ v, uploads, approved, work }: { v: Required<PendingProfile>; uploads: boolean; approved: boolean; work: WorkOption[] }) {
  const [state, action, pending] = useActionState<ActionState, FormData>(saveMyProfile, IDLE);
  const banner = useRef<HTMLDivElement>(null);
  const [links, setLinks] = useState(v.socials.length ? v.socials : [{ label: "", href: "" }]);
  useEffect(() => {
    if (state.status !== "idle") banner.current?.focus();
  }, [state]);
  const e = state.status === "error" ? (state.fieldErrors ?? {}) : {};
  const inv = (k: string) => (e[k] ? true : undefined);

  return (
    <form action={action} className="hb-form" noValidate>
      <div ref={banner} tabIndex={-1} role={state.status === "error" ? "alert" : "status"} style={{ outline: "none" }}>
        {state.status !== "idle" ? (
          <p className="hb-banner" data-tone={state.status === "ok" ? "ok" : "error"}>
            {state.message}
          </p>
        ) : null}
      </div>
      <div className="hb-two">
        <label className="field">
          Name
          <input className="input" name="name" defaultValue={v.name} maxLength={80} required aria-invalid={inv("name")} aria-describedby="name-err" />
          <Err id="name-err" msg={e.name} />
        </label>
        <label className="field">
          Handle
          <input className="input" name="handle" defaultValue={v.handle} maxLength={40} required aria-invalid={inv("handle")} aria-describedby="handle-hint handle-err" />
          <span id="handle-hint" className="hb-hint">
            Your page: shakilxvs.com/team/handle
          </span>
          <Err id="handle-err" msg={e.handle} />
        </label>
      </div>
      <div className="hb-two">
        <label className="field">
          Role
          <input className="input" value={v.role} readOnly aria-describedby="role-hint" />
          <span id="role-hint" className="hb-hint">
            Set by the owner.
          </span>
        </label>
        <label className="field">
          Location
          <input className="input" name="location" defaultValue={v.location} maxLength={80} placeholder="City, Country" />
        </label>
      </div>
      <label className="field">
        Short bio
        <textarea className="input" name="bio" rows={5} defaultValue={v.bio} maxLength={1200} aria-invalid={inv("bio")} aria-describedby="bio-hint bio-err" />
        <span id="bio-hint" className="hb-hint">
          Two or three sentences, in your own words.
        </span>
        <Err id="bio-err" msg={e.bio} />
      </label>
      <label className="field">
        Focus areas
        <textarea className="input" name="focus" rows={3} defaultValue={v.focus.join("\n")} aria-invalid={inv("focus")} aria-describedby="focus-hint focus-err" />
        <span id="focus-hint" className="hb-hint">
          What you work on, e.g. Shopify stores or design systems. One per line, up to 12.
        </span>
        <Err id="focus-err" msg={e.focus} />
      </label>
      <ProfileExtrasFields
        initial={{ skills: v.skills, technologies: v.technologies, experience: v.experience, projects: v.projects }}
        work={work}
        errors={{ skills: e.skills, technologies: e.technologies, experience: e.experience, projects: e.projects }}
        hintClass="hb-hint"
        errorClass="hb-err"
      />
      <fieldset className="field" style={{ border: 0, padding: 0, margin: 0 }}>
        <legend style={{ padding: 0, marginBottom: 8 }}>Social links</legend>
        {links.map((l, i) => (
          <div key={i} className="hb-two" style={{ marginBottom: 8 }}>
            <input className="input" name="linkLabel" defaultValue={l.label} maxLength={40} placeholder="Label, e.g. GitHub" aria-label={`Link ${i + 1} label`} />
            <input className="input" name="linkHref" defaultValue={l.href} maxLength={300} placeholder="https://" aria-label={`Link ${i + 1} address`} />
          </div>
        ))}
        {links.length < 8 ? (
          <button type="button" className="btn bs" style={{ alignSelf: "flex-start" }} onClick={() => setLinks((x) => [...x, { label: "", href: "" }])}>
            Add a link
          </button>
        ) : null}
        <Err id="links-err" msg={e.links} />
      </fieldset>
      <PhotoField initial={v.photo} uploads={uploads} error={e.photo} />
      <fieldset className="field" style={{ border: 0, padding: 0, margin: 0 }}>
        <legend style={{ padding: 0, marginBottom: 8 }}>Who can see your profile</legend>
        {(
          [
            ["public", "Public: listed on shakilxvs.com/team"],
            ["team", "Team only: visible in the hub, not on the site"],
            ["hidden", "Hidden"],
          ] as const
        ).map(([val, label]) => (
          <label key={val} className="flex items-center gap-2" style={{ minHeight: 40 }}>
            <input type="radio" name="visibility" value={val} defaultChecked={v.visibility === val} />
            {label}
          </label>
        ))}
      </fieldset>
      <div style={{ display: "flex", flexWrap: "wrap", gap: 10 }}>
        <button type="submit" name="intent" value="submit" className="btn bp" disabled={pending}>
          {approved ? "Send changes for approval" : "Send for approval"}
        </button>
        <button type="submit" name="intent" value="draft" className="btn bs" disabled={pending}>
          Save draft
        </button>
      </div>
    </form>
  );
}

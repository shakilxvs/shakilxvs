import type { Metadata } from "next";
import Link from "next/link";
import { env } from "@/env";
import { requireAdmin } from "@/modules/admin/context";
import { renderEmail } from "@/modules/email";
import { getComposition, listCompositions, listSignatures } from "@/modules/email/composer";
import { normalize, type Block } from "@/modules/email/rich";
import { isTemplateName, templateMeta, templateText, TEMPLATE_NAMES, TEMPLATES, type TemplateName } from "@/modules/email/templates";
import { loadEmailCopy } from "@/modules/email";
import { EmailTextEditor, type TextFieldDef } from "./text-editor";
import { testRecipient } from "@/modules/email/tokens";
import { previewDoc } from "@/modules/email/preview";
import { TestSendForm } from "../forms";
import { DeleteTemplateForm } from "../_composer/row-forms";
import { TemplateEditor, type TemplateValues } from "../_composer/template-editor";

export const metadata: Metadata = { title: "Templates" };

const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";

const CATEGORY_LABELS: Record<string, string> = {
  auth: "Sign-in",
  security: "Security",
  inquiry: "Inquiries",
  team: "Team",
  recruitment: "Recruitment",
  billing: "Billing",
  shop: "Shop",
  announcement: "Announcements",
  direct: "Written emails",
  subscription: "Subscriptions",
};

export default async function Page({ searchParams }: PageProps<"/admin/email/templates">) {
  const ctx = await requireAdmin("/admin/email/templates");
  const sp = await searchParams;
  const t = one(sp.t);
  const mine = one(sp.mine);
  const [saved, signatures] = await Promise.all([listCompositions(ctx.db, "template"), listSignatures(ctx.db)]);
  const editing = mine === "new" ? null : /^[0-9a-f-]{36}$/i.test(mine) ? await getComposition(ctx.db, mine, "template") : null;
  const showEditor = mine === "new" || !!editing;
  const layout = t === "_layout";
  // The shared footer is shown (and edited) in an announcement, which has the unsubscribe line.
  const name: TemplateName = layout ? "announcement" : isTemplateName(t) ? t : TEMPLATE_NAMES[0]!;
  const target = layout ? "_layout" : name;
  const text = templateText(target);
  const own: Record<string, string> = text ? ((await loadEmailCopy().catch((): Record<string, Record<string, string>> => ({})))[target] ?? {}) : {};
  const fields: TextFieldDef[] = text
    ? Object.entries(text.copy).map(([key, e]) => ({ key, label: e.label, hint: e.hint, multiline: e.multiline, kind: e.kind, def: e.default, value: own[key] ?? e.default }))
    : [];
  const scheme = one(sp.scheme) === "dark" ? "dark" : "light";
  const device = one(sp.device) === "mobile" ? "mobile" : "desktop";
  const def = TEMPLATES[name];
  const meta = templateMeta(name);
  const rendered = await renderEmail(name, def.component.PreviewProps as never);
  const to = testRecipient(ctx.email, env().ADMIN_EMAILS);
  const href = (n: string, s = scheme, d = device) =>
    `/admin/email/templates?t=${n}${s === "dark" ? "&scheme=dark" : ""}${d === "mobile" ? "&device=mobile" : ""}`;
  const initial: TemplateValues = editing
    ? {
        id: editing.id,
        name: editing.name,
        subject: editing.subject,
        preheader: editing.preheader,
        body: normalize(Array.isArray(editing.body) ? (editing.body as Block[]) : []),
        signatureId: editing.signatureId ?? "",
      }
    : {
        id: "",
        name: "",
        subject: "",
        preheader: "",
        body: [],
        signatureId: "",
      };

  return (
    <div className="e-grid">
      <nav className="a-card" aria-label="Templates">
        <div className="a-card-h">
          <h2>Your templates</h2>
          <Link className="btn bs a-btn a-btn-sm" href="/admin/email/templates?mine=new">
            New
          </Link>
        </div>
        {saved.length ? (
          saved.map((s) => (
            <Link key={s.id} className="e-tp" href={`/admin/email/templates?mine=${s.id}`} aria-current={s.id === editing?.id ? "true" : undefined}>
              <strong>{s.name}</strong>
              <span>{s.subject || "No subject"}</span>
            </Link>
          ))
        ) : (
          <p className="e-note">Save messages you send often, then start an email from one in Compose.</p>
        )}
        <div className="a-card-h" style={{ borderTop: "1px solid var(--line)" }}>
          <h2>System emails</h2>
          <span className="a-hint">{TEMPLATE_NAMES.length}</span>
        </div>
        {TEMPLATE_NAMES.map((n) => (
          <Link key={n} className="e-tp" href={href(n)} aria-current={!showEditor && !layout && n === name ? "true" : undefined}>
            <strong>{n}</strong>
            <span>{CATEGORY_LABELS[templateMeta(n).category] ?? templateMeta(n).category}</span>
          </Link>
        ))}
        <Link className="e-tp" href={href("_layout")} aria-current={!showEditor && layout ? "true" : undefined}>
          <strong>Shared footer</strong>
          <span>Words at the bottom of every email</span>
        </Link>
      </nav>

      {showEditor ? (
        <div className="ec-tplpane">
          <div className="ec-top">
            <h2 className="ec-title">{editing ? editing.name : "New template"}</h2>
            {editing ? <DeleteTemplateForm id={editing.id} /> : null}
          </div>
          {one(sp.deleted) ? (
            <p className="a-banner" data-tone="ok" role="status" style={{ margin: "0 0 16px" }}>
              Template deleted.
            </p>
          ) : null}
          <TemplateEditor
            key={editing?.id ?? "new"}
            initial={initial}
            signatures={signatures.map((x) => ({
              id: x.id,
              label: x.label,
              isDefault: x.isDefault,
            }))}
          />
        </div>
      ) : (
        <section className="a-card" aria-labelledby="tpl-h">
          <div className="a-card-h">
            <h2 id="tpl-h">{layout ? "Shared footer" : name}</h2>
            <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
              <nav className="seg" aria-label="Screen size">
                {(["desktop", "mobile"] as const).map((d) => (
                  <Link
                    key={d}
                    className="sg"
                    href={href(target, scheme, d)}
                    aria-current={d === device ? "page" : undefined}
                    style={{
                      display: "inline-flex",
                      alignItems: "center",
                      textDecoration: "none",
                    }}
                  >
                    {d === "desktop" ? "Desktop" : "Phone"}
                  </Link>
                ))}
              </nav>
              <nav className="seg" aria-label="Color scheme">
                {(["light", "dark"] as const).map((s) => (
                  <Link
                    key={s}
                    className="sg"
                    href={href(target, s)}
                    aria-current={s === scheme ? "page" : undefined}
                    style={{
                      display: "inline-flex",
                      alignItems: "center",
                      textDecoration: "none",
                    }}
                  >
                    {s === "light" ? "Light" : "Dark"}
                  </Link>
                ))}
              </nav>
            </div>
          </div>
          <dl className="e-meta">
            <dt>From</dt>
            <dd>{env().EMAIL_FROM}</dd>
            {text ? null : (
              <>
                <dt>Subject</dt>
                <dd>{rendered.subject}</dd>
              </>
            )}
            <dt>Category</dt>
            <dd>
              {CATEGORY_LABELS[meta.category] ?? meta.category}
              {meta.critical ? " · critical (uses the reserved part of the daily limit)" : ""}
            </dd>
          </dl>
          <div className="a-card-b" style={{ borderBottom: "1px solid var(--line)" }}>
            <TestSendForm template={name} to={to} />
          </div>
          {text ? (
            <EmailTextEditor
              key={`${target}-${scheme}-${device}`}
              version={JSON.stringify(own)}
              target={target}
              title={layout ? "the shared footer" : name}
              fields={fields}
              vars={text.vars}
              initialSubject={rendered.subject}
              initialHtml={rendered.html}
              scheme={scheme}
              device={device}
              saved={Object.keys(own).length > 0}
            />
          ) : (
            <div className="e-canvas ec-canvas" data-scheme={scheme} data-device={device}>
              <iframe
                className="e-frame ec-frame"
                title={`${name} preview, ${scheme} mode`}
                sandbox=""
                srcDoc={previewDoc(rendered.html, scheme, device)}
                referrerPolicy="no-referrer"
              />
            </div>
          )}
          <p className="e-note">
            {text ? "" : "Its words are written when you send it, in Compose. "}Rendered with sample content in the shared layout. Dark shows what clients that honor prefers-color-scheme display; Gmail and Outlook adjust colors
            on their own.
          </p>
        </section>
      )}
    </div>
  );
}

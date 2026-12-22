import type { Metadata } from "next";
import Link from "next/link";
import { env } from "@/env";
import { requireAdmin } from "@/modules/admin/context";
import { isTemplateName, renderTemplate, templateMeta, TEMPLATE_NAMES, TEMPLATES, type TemplateName } from "@/modules/email/templates";
import { testRecipient } from "@/modules/email/tokens";
import { DARK_CSS, siteOrigin } from "../../../../../emails/_components/brand";
import { TestSendForm } from "../forms";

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
  subscription: "Subscriptions",
};

const DARK_RULES = new Map(
  [...DARK_CSS.matchAll(/\.(sx-[a-z]+)(?:,[^{]*)?\{([^}]*)\}/g)].map(([, cls, decl]) => [cls, decl.replaceAll("!important", "").trim()] as const),
);

/**
 * The email as it would be sent, made safe for an admin page with a strict nonce CSP. The
 * srcdoc document inherits that CSP, and the nonce changes on every client navigation, so the
 * preview carries no <style> at all: dark mode is shown by applying the email's own
 * prefers-color-scheme rules as inline styles (allowed by style-src-attr). Links to our own
 * images point at this origin, so previews work on any host.
 */
function previewDoc(html: string, scheme: "light" | "dark") {
  let doc = html.replaceAll(`${siteOrigin()}/`, "/").replace(/<style[^>]*>[\s\S]*?<\/style>/g, "");
  if (scheme === "dark") {
    doc = doc.replace(/<[a-zA-Z][^>]*\sclass="([^"]*)"[^>]*>/g, (tag, cls: string) => {
      const extra = cls
        .split(/\s+/)
        .map((c) => DARK_RULES.get(c))
        .filter(Boolean)
        .join(";");
      if (!extra) return tag;
      if (/\sstyle="/.test(tag)) return tag.replace(/\sstyle="([^"]*)"/, (_m, st: string) => ` style="${st.replace(/;?\s*$/, ";")}${extra}"`);
      return tag.replace(/\s*(\/?)>$/, ` style="${extra}"$1>`);
    });
    // React Email's Body repeats its background on the first <td> (the .sx-body>…>td rule).
    const body = DARK_RULES.get("sx-body");
    const at = doc.indexOf("<td", doc.indexOf("<body"));
    if (body && at > 0) {
      const end = doc.indexOf(">", at);
      const tag = doc.slice(at, end + 1);
      const fixed = /\sstyle="/.test(tag) ? tag.replace(/\sstyle="([^"]*)"/, (_m, st: string) => ` style="${st.replace(/;?\s*$/, ";")}${body}"`) : tag.replace(/>$/, ` style="${body}">`);
      doc = doc.slice(0, at) + fixed + doc.slice(end + 1);
    }
  }
  return doc;
}

export default async function Page({ searchParams }: PageProps<"/admin/email/templates">) {
  const ctx = await requireAdmin("/admin/email/templates");
  const sp = await searchParams;
  const t = one(sp.t);
  const name: TemplateName = isTemplateName(t) ? t : TEMPLATE_NAMES[0]!;
  const scheme = one(sp.scheme) === "dark" ? "dark" : "light";
  const def = TEMPLATES[name];
  const meta = templateMeta(name);
  const rendered = await renderTemplate(name, def.component.PreviewProps as never);
  const to = testRecipient(ctx.email, env().ADMIN_EMAILS);
  const href = (n: string, s = scheme) => `/admin/email/templates?t=${n}${s === "dark" ? "&scheme=dark" : ""}`;

  return (
    <div className="e-grid">
      <nav className="a-card" aria-label="Templates">
        <div className="a-card-h">
          <h2>Templates</h2>
          <span className="a-hint">{TEMPLATE_NAMES.length}</span>
        </div>
        {TEMPLATE_NAMES.map((n) => (
          <Link key={n} className="e-tp" href={href(n)} aria-current={n === name ? "true" : undefined}>
            <strong>{n}</strong>
            <span>{CATEGORY_LABELS[templateMeta(n).category] ?? templateMeta(n).category}</span>
          </Link>
        ))}
      </nav>

      <section className="a-card" aria-labelledby="tpl-h">
        <div className="a-card-h">
          <h2 id="tpl-h">{name}</h2>
          <nav className="seg" aria-label="Color scheme">
            {(["light", "dark"] as const).map((s) => (
              <Link
                key={s}
                className="sg"
                href={href(name, s)}
                aria-current={s === scheme ? "page" : undefined}
                aria-pressed={s === scheme}
                style={{ display: "inline-flex", alignItems: "center", textDecoration: "none" }}
              >
                {s === "light" ? "Light" : "Dark"}
              </Link>
            ))}
          </nav>
        </div>
        <dl className="e-meta">
          <dt>From</dt>
          <dd>{env().EMAIL_FROM}</dd>
          <dt>Subject</dt>
          <dd>{rendered.subject}</dd>
          <dt>Category</dt>
          <dd>
            {CATEGORY_LABELS[meta.category] ?? meta.category}
            {meta.critical ? " · critical (uses the reserved part of the daily limit)" : ""}
          </dd>
        </dl>
        <div className="a-card-b" style={{ borderBottom: "1px solid var(--line)" }}>
          <TestSendForm template={name} to={to} />
        </div>
        <div className="e-canvas" data-scheme={scheme}>
          <iframe
            className="e-frame"
            title={`${name} preview, ${scheme} mode`}
            sandbox=""
            srcDoc={previewDoc(rendered.html, scheme)}
            referrerPolicy="no-referrer"
          />
        </div>
        <p className="e-note">Rendered with sample content. Dark shows what clients that honor prefers-color-scheme display; Gmail and Outlook adjust colors on their own.</p>
      </section>
    </div>
  );
}

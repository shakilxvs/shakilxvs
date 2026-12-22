import { DARK_CSS, MOBILE_CSS, siteOrigin } from "../../../emails/_components/brand";

/** Turns a rendered email into a document an admin page can show in a sandboxed iframe. Pure. */

const rulesOf = (css: string) =>
  new Map([...css.matchAll(/\.(sx-[a-z]+)(?:,[^{]*)?\{([^}]*)\}/g)].map(([, cls, decl]) => [cls, decl.replaceAll("!important", "").trim()] as const));

const DARK_RULES = rulesOf(DARK_CSS);
const MOBILE_RULES = rulesOf(MOBILE_CSS.slice(MOBILE_CSS.indexOf("{") + 1));

function applyClassRules(doc: string, rules: Map<string, string>): string {
  return doc.replace(/<[a-zA-Z][^>]*\sclass="([^"]*)"[^>]*>/g, (tag, cls: string) => {
    const extra = cls
      .split(/\s+/)
      .map((c) => rules.get(c))
      .filter(Boolean)
      .join(";");
    if (!extra) return tag;
    if (/\sstyle="/.test(tag)) return tag.replace(/\sstyle="([^"]*)"/, (_m, st: string) => ` style="${st.replace(/;?\s*$/, ";")}${extra}"`);
    return tag.replace(/\s*(\/?)>$/, ` style="${extra}"$1>`);
  });
}

/**
 * The email as it would be sent, made safe for an admin page with a strict nonce CSP. The
 * srcdoc document inherits that CSP, and the nonce changes on every client navigation, so the
 * preview carries no <style> at all: dark mode (and the phone layout) are shown by applying the
 * email's own media-query rules as inline styles (allowed by style-src-attr). Links to our own
 * images point at this origin, so previews work on any host.
 */
export function previewDoc(html: string, scheme: "light" | "dark", device: "desktop" | "mobile" = "desktop"): string {
  let doc = html.replaceAll(`${siteOrigin()}/`, "/").replace(/<style[^>]*>[\s\S]*?<\/style>/g, "");
  if (device === "mobile") doc = applyClassRules(doc, MOBILE_RULES);
  if (scheme === "dark") {
    doc = applyClassRules(doc, DARK_RULES);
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

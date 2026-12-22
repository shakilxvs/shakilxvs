import { isPaletteColor, richImageSrc } from "@/lib/rich-text";

/**
 * Cleans pasted HTML (Word, Google Docs, web pages) before ProseMirror parses it into the
 * editor's schema. The parser already drops what the schema cannot hold; this maps what it
 * would otherwise misread: h1 → h2 and h5/h6 → h4, inline styles (except alignment and our own
 * palette colours), foreign pictures, scripts and styles.
 */
export function cleanPastedHtml(html: string): string {
  if (typeof DOMParser === "undefined") return html;
  const doc = new DOMParser().parseFromString(html, "text/html");
  const body = doc.body;

  body.querySelectorAll("script, style, meta, link, title, template, iframe, object, embed, svg, canvas, form, input, button, select, textarea").forEach((el) => el.remove());

  const rename = (el: Element, tag: string) => {
    const next = doc.createElement(tag);
    for (const a of Array.from(el.attributes)) next.setAttribute(a.name, a.value);
    while (el.firstChild) next.appendChild(el.firstChild);
    el.replaceWith(next);
  };
  body.querySelectorAll("h1").forEach((el) => rename(el, "h2"));
  body.querySelectorAll("h5, h6").forEach((el) => rename(el, "h4"));

  // Formatting written as styles (Google Docs, Word) becomes tags before the styles go.
  const unwrap = (el: Element) => el.replaceWith(...Array.from(el.childNodes));
  body.querySelectorAll("b, strong").forEach((el) => {
    if (el instanceof HTMLElement && /^(normal|[1-4]00)$/.test(el.style.fontWeight)) unwrap(el);
  });
  body.querySelectorAll("span").forEach((span) => {
    const st = span.style;
    const weight = st.fontWeight;
    const deco = `${st.textDecoration} ${st.textDecorationLine}`;
    const tags = [
      weight === "bold" || weight === "bolder" || Number(weight) >= 600 ? "strong" : "",
      st.fontStyle === "italic" ? "em" : "",
      deco.includes("underline") ? "u" : "",
      deco.includes("line-through") ? "s" : "",
    ].filter(Boolean);
    if (!tags.length) return;
    const outer = doc.createElement(tags[0]);
    let inner = outer;
    for (const t of tags.slice(1)) inner = inner.appendChild(doc.createElement(t));
    while (span.firstChild) inner.appendChild(span.firstChild);
    span.appendChild(outer);
  });

  body.querySelectorAll("img").forEach((img) => {
    if (!richImageSrc(img.getAttribute("src"))) img.remove();
  });

  body.querySelectorAll("*").forEach((el) => {
    const align = el instanceof HTMLElement ? el.style.textAlign : "";
    const color = el.getAttribute("data-color");
    for (const a of Array.from(el.attributes)) {
      const keep = ["href", "src", "alt", "width", "height", "colspan", "rowspan", "data-color"].includes(a.name);
      if (!keep) el.removeAttribute(a.name);
    }
    if (/^(P|H[1-6])$/.test(el.tagName) && (align === "center" || align === "right")) el.setAttribute("style", `text-align: ${align}`);
    else if (el.tagName === "SPAN" && isPaletteColor(color)) el.setAttribute("style", `color: var(--${color})`);
    else if (el.hasAttribute("data-color")) el.removeAttribute("data-color");
  });

  return body.innerHTML;
}

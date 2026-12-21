import { parseInline } from "@/lib/markdown";

/** Renders markdown inline marks (**bold**, *italic*, `code`, safe links) as React elements. */
export function InlineText({ text }: { text: string }) {
  return parseInline(text).map((p, i) => {
    switch (p.kind) {
      case "strong":
        return <strong key={i}>{p.text}</strong>;
      case "em":
        return <em key={i}>{p.text}</em>;
      case "code":
        return <code key={i}>{p.text}</code>;
      case "link": {
        const external = /^https?:/i.test(p.href);
        return (
          <a key={i} href={p.href} {...(external ? { rel: "noopener noreferrer", target: "_blank" } : {})}>
            {p.text}
          </a>
        );
      }
      default:
        return p.text;
    }
  });
}

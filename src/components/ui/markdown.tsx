import { InlineText } from "@/components/ui/inline-text";
import { markdownToBlocks } from "@/lib/markdown";

/** Renders CMS markdown as typed React blocks (no HTML strings are injected). Server only. */
export function Markdown({ text }: { text: string }) {
  return markdownToBlocks(text).flatMap((b, i) => {
    switch (b.type) {
      case "h2":
        return [
          <h2 key={i}>
            <InlineText text={b.text} />
          </h2>,
        ];
      case "h3":
        return [
          <h3 key={i}>
            <InlineText text={b.text} />
          </h3>,
        ];
      case "blockquote":
        return [
          <blockquote key={i}>
            <InlineText text={b.text} />
          </blockquote>,
        ];
      case "ul":
      case "ol": {
        const List = b.type;
        return [
          <List key={i}>
            {b.items.map((item, j) => (
              <li key={j}>
                <InlineText text={item} />
              </li>
            ))}
          </List>,
        ];
      }
      default:
        return b.text
          .split(/\n+/)
          .filter((t) => t.trim())
          .map((t, j) => (
            <p key={`${i}-${j}`}>
              <InlineText text={t} />
            </p>
          ));
    }
  });
}

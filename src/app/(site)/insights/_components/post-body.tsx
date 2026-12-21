import { InlineText } from "@/components/ui/inline-text";
import type { Block } from "@/modules/blog";

/** Paragraph text keeps its line breaks as separate paragraphs. */
const paras = (text: string) => text.split(/\n+/).filter((t) => t.trim());

/** Renders an article's typed blocks. Server only; no HTML strings are injected. */
export function PostBody({ blocks }: { blocks: Block[] }) {
  return blocks.flatMap((b, i) => {
    switch (b.type) {
      case "p":
        return paras(b.text).map((t, j) => <p key={`${i}-${j}`}>
            <InlineText text={t} />
          </p>);
      case "h2":
        return [<h2 key={i}>
            <InlineText text={b.text} />
          </h2>];
      case "h3":
        return [<h3 key={i}>
            <InlineText text={b.text} />
          </h3>];
      case "blockquote":
        return [<blockquote key={i}>
            <InlineText text={b.text} />
          </blockquote>];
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
    }
  });
}

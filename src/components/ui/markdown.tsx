import { RichContent } from "@/components/ui/rich-content";

/**
 * Renders a CMS long-text value as React blocks (no HTML strings are injected). Accepts both
 * formats: a rich-text document (JSON from the editor) or legacy markdown. Server only.
 */
export function Markdown({ text }: { text: string }) {
  return <RichContent value={text} />;
}

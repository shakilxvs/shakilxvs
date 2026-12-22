import "./rich-text.css";
import { RichContent } from "@/components/ui/rich-content";

/** Read-only rich text in the admin (document JSON or legacy markdown), styled like the editor. */
export function RichPreview({ value }: { value: string | null | undefined }) {
  return (
    <div className="rt-prose">
      <RichContent value={value ?? ""} />
    </div>
  );
}

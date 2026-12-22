import Link from "next/link";
import { PracticeGlyph, glyphFor } from "@/components/tech/glyphs";
import { StackStrip } from "@/components/tech/stack-strip";
import type { Practice } from "@/modules/services";

/** Whole-card link to a practice: its isometric glyph, name, one line and the tools it uses. */
export function PracticeCard({ practice, index = 0 }: { practice: Practice; index?: number }) {
  return (
    <Link href={`/services/${practice.slug}`} className="pc">
      <PracticeGlyph kind={glyphFor(practice.slug, index)} size={64} className="pcg" />
      <span className="pcb">
        <span className="pcn">{practice.name}</span>
        <span className="pcd">{practice.short}</span>
      </span>
      <StackStrip items={practice.tools.slice(0, 4)} size="sm" className="pcs" />
    </Link>
  );
}

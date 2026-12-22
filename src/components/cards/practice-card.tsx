import Link from "next/link";
import { PracticeGlyph, glyphFor } from "@/components/tech/glyphs";
import { StackStrip } from "@/components/tech/stack-strip";
import type { Practice } from "@/modules/services";
import s from "./practice-card.module.css";

/** Class for the list item around each card in a row of practice cards: lines up their parts across the row. */
export const practiceItemClass = s.item;

/**
 * Whole-card link to a practice: its isometric glyph, name, one line and the tools it uses.
 * `large` (Services index) sets the glyph on a dotted plate and shows more tools.
 */
export function PracticeCard({ practice, index = 0, large = false }: { practice: Practice; index?: number; large?: boolean }) {
  const glyph = glyphFor(practice.slug, index);
  return (
    <Link href={`/services/${practice.slug}`} className={large ? `pc pcl ${s.card} ${s.large}` : `pc ${s.card}`}>
      {large ? (
        <span className="pcp">
          <PracticeGlyph kind={glyph} size={112} />
        </span>
      ) : (
        <PracticeGlyph kind={glyph} size={64} className="pcg" />
      )}
      <span className="pcb">
        {large && practice.category ? <span className="tag pck">{practice.category}</span> : null}
        <span className="pcn">{practice.name}</span>
        <span className="pcd">{practice.short}</span>
      </span>
      <span className="pcs">
        <StackStrip items={practice.tools.slice(0, large ? 6 : 4)} size="sm" />
      </span>
    </Link>
  );
}

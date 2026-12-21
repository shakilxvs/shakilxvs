import Link from "next/link";
import { ArrowCircle } from "@/components/ui/icons";
import { pastel } from "@/components/ui/pastel";
import type { Practice } from "@/modules/services";

/** Whole-card link to a practice, on its pastel. */
export function PracticeCard({ practice }: { practice: Practice }) {
  return (
    <Link href={`/services/${practice.slug}`} className="pc pastel lift" style={pastel(practice.pastel)}>
      <span>
        <span className="pcn">{practice.name}</span>
        <span className="pcd">{practice.short}</span>
      </span>
      <ArrowCircle />
    </Link>
  );
}

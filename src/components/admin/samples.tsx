import Link from "next/link";
import { StatusPill } from "@/components/admin/ui";
import { SAMPLES_OFF_LABEL, liveStatus } from "@/modules/samples/rules";

/**
 * Shared admin markers for sample content (src/modules/samples). Every list that can hold samples
 * (Team, Careers, LogBook, Shop) uses these, so "Sample" looks and reads the same everywhere.
 */

/** Small "Sample" badge beside a row's name. */
export function SampleTag() {
  return (
    <span className="tag" style={{ marginLeft: 8, fontSize: 12 }} title="Sample content: replace it with your own, or remove it.">
      Sample
    </span>
  );
}

/** The row's status pill, saying "Hidden (samples off)" for a published sample the site hides. */
export function LiveStatusPill({ status, sample, showSamples }: { status: string; sample: boolean; showSamples: boolean }) {
  const s = liveStatus(status, sample, showSamples);
  return s === "samples_off" ? <StatusPill status="draft" label={SAMPLES_OFF_LABEL} /> : <StatusPill status={status} />;
}

/** "Replace" for a sample row: opens its editor, where the content is swapped and Sample unticked. */
export function ReplaceSampleLink({ href }: { href: string }) {
  return (
    <Link href={href} className="a-hint" style={{ marginLeft: 8 }}>
      Replace
    </Link>
  );
}

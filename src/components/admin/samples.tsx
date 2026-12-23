import Link from "next/link";
import { StatusPill } from "@/components/admin/ui";
import { SAMPLES_OFF_LABEL, liveStatus } from "@/modules/samples/rules";

/**
 * Shared admin markers for sample content (src/modules/samples). Every list that can hold samples
 * (Team, Careers, LogBook, Shop) uses these, so "Sample" looks and reads the same everywhere.
 */

/** Small dashed "Sample" pill: stand-in content, not the owner's own. */
export function SampleTag() {
  return (
    <span className="a-sample" title="Sample content: replace it with your own, or remove it.">
      Sample
    </span>
  );
}

/**
 * The line under a sample row's name: the Sample pill and "Replace", which opens its editor (where
 * the content is swapped and Sample unticked). One look on every list.
 */
export function SampleMarker({ href }: { href: string }) {
  return (
    <span className="a-flags">
      <SampleTag />
      <Link href={href} className="a-sample-act">
        Replace
      </Link>
    </span>
  );
}

/** The row's status pill, saying "Hidden (samples off)" for a published sample the site hides. */
export function LiveStatusPill({ status, sample, showSamples }: { status: string; sample: boolean; showSamples: boolean }) {
  const s = liveStatus(status, sample, showSamples);
  return s === "samples_off" ? <StatusPill status="draft" label={SAMPLES_OFF_LABEL} /> : <StatusPill status={status} />;
}


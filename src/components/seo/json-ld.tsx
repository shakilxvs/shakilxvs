import { serializeLd } from "@/lib/seo/jsonld";

/** A JSON-LD data block. Not executed, so the CSP does not apply to it. */
export function JsonLd({ data }: { data: Record<string, unknown> | Record<string, unknown>[] }) {
  return <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: serializeLd(data) }} />;
}

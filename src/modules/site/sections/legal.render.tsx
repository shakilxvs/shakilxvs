import s from "@/app/(site)/privacy/legal.module.css";
import { Markdown } from "@/components/ui/markdown";
import { PageHero } from "@/components/ui/page-hero";
import { DraftTag } from "@/components/ui/placeholders";
import { formatDate } from "@/lib/format";
import { getShowPlaceholders } from "@/modules/settings";
import type { LegalBodyProps, LegalHeroProps } from "./legal.defs";
import type { SectionComponent } from "./types";


/** A part heading. "Title {#anchor}" gives it an id, so other pages can link to /privacy#anchor. */
function Heading({ text }: { text: string }) {
  const m = /^(.*?)\s*\{#([a-z0-9-]{1,40})\}$/.exec(text);
  return m ? <h2 id={m[2]}>{m[1]}</h2> : <h2>{text}</h2>;
}
const Hero: SectionComponent<LegalHeroProps> = ({ props: p, ctx }) => {
  const date = /^\d{4}-\d{2}-\d{2}$/.test(p.updated) ? p.updated : "";
  return (
    <PageHero id={ctx.id("page-h")} kicker={p.kicker || undefined} title={p.title} lead={p.lead || undefined}>
      {date || p.draftTag ? (
        <p className={s.meta}>
          {date ? (
            <span>
              {p.updatedLabel} <time dateTime={date}>{formatDate(date)}</time>
            </span>
          ) : null}
          {p.draftTag ? <DraftTag>{p.draftTag}</DraftTag> : null}
        </p>
      ) : null}
    </PageHero>
  );
};

const Body: SectionComponent<LegalBodyProps> = async ({ props: p }) => {
  const showPlaceholders = p.parts.some((part) => part.sampleOnly) ? await getShowPlaceholders() : false;
  return (
    <section className="bgp" aria-label={p.label}>
      <div className="w">
        <div className={s.prose}>
          {p.parts
            .filter((part) => !part.sampleOnly || showPlaceholders)
            .flatMap((part, i) => [part.heading ? <Heading key={`h${i}`} text={part.heading} /> : null, <Markdown key={`b${i}`} text={part.body} />])}
        </div>
      </div>
    </section>
  );
};

export const renderers: Record<string, SectionComponent<never>> = {
  "legal.hero": Hero,
  "legal.body": Body,
};

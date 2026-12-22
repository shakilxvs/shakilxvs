import Link from "next/link";
import type { CSSProperties } from "react";
import { CldImage } from "@/components/ui/cld-image";
import { CtaPanel } from "@/components/ui/cta-panel";
import { ClientStrip, TestimonialSection } from "@/components/site/showcase";
import { listTestimonials } from "@/modules/showcase";
import { Markdown } from "@/components/ui/markdown";
import { PageHero } from "@/components/ui/page-hero";
import { pastel } from "@/components/ui/pastel";
import {
  toEmbedUrl,
  type CtaProps,
  type EmbedProps,
  type FaqProps,
  type GalleryProps,
  type HeroProps,
  type ImageTextProps,
  type LogosProps,
  type RichTextProps,
  type SpacerProps,
  type StatsProps,
  type TestimonialProps,
  type TestimonialsProps,
} from "./blocks.defs";
import { BlockStyles, type BlockStyleKey } from "./blocks.styles";
// Class names; their CSS comes from ./blocks.styles, emitted only where a block is used.
const s = {
  prose: "cms-prose",
  wide: "cms-wide",
  title: "cms-title",
  split: "cms-split",
  img: "cms-img",
  grid: "cms-grid",
  faq: "cms-faq",
  stats: "cms-stats",
  logos: "cms-logos",
  quotes: "cms-quotes",
  who: "cms-who",
  frame: "cms-frame",
  "space-s": "cms-space-s",
  "space-m": "cms-space-m",
  "space-l": "cms-space-l",
} as const;
import type { SectionComponent } from "./types";

const linked = (l: { label: string; href: string }) => Boolean(l.label && l.href);

const Logos: SectionComponent<LogosProps> = ({ props: p, ctx }) => {
  // No logos of its own: the shared "Worked with" marks from Admin → Logos (else sample slots).
  if (!p.logos.length) return <ClientStrip title={p.title} count={p.placeholderCount} />;
  return (
    <section className="bgp" aria-labelledby={ctx.id("logos-h")} style={{ padding: "8px 0 clamp(72px, 8vw, 112px)" }}>
      <div className="w">
        <h2 id={ctx.id("logos-h")} className="d" style={{ margin: "0 0 20px", fontSize: 18, fontWeight: 700, color: "var(--ink2)" }}>
          {p.title}
        </h2>
        <ul className={s.logos}>
          {p.logos.map((l, i) => {
            const img = l.image ? (
              <CldImage path={l.image.path} alt={l.image.alt || l.name} width={l.image.width} height={l.image.height} sizes="160px" />
            ) : (
              <span className="d" style={{ fontWeight: 700, fontSize: 20 }}>
                {l.name}
              </span>
            );
            return (
              <li key={i}>
                {l.href ? (
                  <a href={l.href} aria-label={l.name} rel="noopener noreferrer">
                    {img}
                  </a>
                ) : (
                  img
                )}
              </li>
            );
          })}
        </ul>
      </div>
    </section>
  );
};

const Testimonial: SectionComponent<TestimonialProps> = ({ props: p }) => {
  // No quote of its own: the featured published testimonial from Admin → Testimonials.
  if (!p.quote) return <TestimonialSection />;
  return (
    <section className="bgp sec" aria-label="Client testimonial">
      <div className="w">
        <figure className="qt pastel rv" style={pastel(1)}>
          <span className="qm" aria-hidden="true">
            &ldquo;
          </span>
          <div style={{ display: "flex", flexDirection: "column", alignItems: "flex-start", gap: 32 }}>
            <blockquote
              className="d"
              style={{ margin: 0, fontWeight: 700, fontSize: "clamp(28px, 3.4vw, 50px)", lineHeight: 1.12, letterSpacing: "-0.04em", maxWidth: "24ch" }}
            >
              {p.quote}
            </blockquote>
            <figcaption style={{ display: "flex", alignItems: "center", gap: 16, flexWrap: "wrap" }}>
              {p.photo ? (
                <CldImage path={p.photo.path} crop="c_fill,g_face,ar_1:1" alt="" width={112} height={112} style={{ width: 56, height: 56, borderRadius: "50%" }} />
              ) : null}
              <span>
                <strong style={{ display: "block", fontSize: 18 }}>{p.name}</strong>
                <span style={{ color: "var(--ink2)" }}>{p.role}</span>
              </span>
              {p.logo ? (
                <CldImage path={p.logo.path} alt={p.logo.alt} width={p.logo.width} height={p.logo.height} style={{ height: 40, width: "auto", marginLeft: 8 }} />
              ) : null}
            </figcaption>
          </div>
        </figure>
      </div>
    </section>
  );
};

const Cta: SectionComponent<CtaProps> = ({ props: p, ctx }) => (
  <CtaPanel id={ctx.id("cta-h")} title={p.title} lead={p.lead} primary={linked(p.primary) ? p.primary : null} showEmail={p.showEmail} />
);

const Hero: SectionComponent<HeroProps> = ({ props: p, ctx }) => (
  <PageHero id={ctx.id("page-h")} kicker={p.kicker || undefined} title={p.title} lead={p.lead || undefined}>
    {linked(p.primary) || linked(p.secondary) ? (
      <div style={{ display: "flex", flexWrap: "wrap", gap: 12 }}>
        {linked(p.primary) ? (
          <Link href={p.primary.href} className="btn bp">
            {p.primary.label}
          </Link>
        ) : null}
        {linked(p.secondary) ? (
          <Link href={p.secondary.href} className="btn bs">
            {p.secondary.label}
          </Link>
        ) : null}
      </div>
    ) : null}
  </PageHero>
);

const RichText: SectionComponent<RichTextProps> = ({ props: p, ctx }) => (
  <section className="bgp" aria-labelledby={p.title ? ctx.id("rt-h") : undefined} style={{ padding: "clamp(40px, 5vw, 72px) 0" }}>
    <div className="w">
      {p.title ? (
        <h2 id={ctx.id("rt-h")} className={`h2 ${s.title}`}>
          {p.title}
        </h2>
      ) : null}
      <div className={`${s.prose} ${p.width === "wide" ? s.wide : ""}`}>
        <Markdown text={p.body} />
      </div>
    </div>
  </section>
);

// Empty library blocks render nothing (like Embed without a URL), so a half-filled page
// never shows an orphan heading over blank space.
const ImageText: SectionComponent<ImageTextProps> = ({ props: p, ctx }) => {
  if (!p.image && !p.body.trim() && !linked(p.action)) return null;
  return (
    <section className="bgp sec" aria-labelledby={p.title ? ctx.id("it-h") : undefined}>
      <div className={p.image ? `w ${s.split}` : "w"} data-side={p.side}>
        {p.image ? (
          <div>
            <CldImage path={p.image.path} alt={p.image.alt} width={p.image.width} height={p.image.height} sizes="(max-width: 760px) 100vw, 600px" className={s.img} />
          </div>
        ) : null}
        <div style={{ display: "flex", flexDirection: "column", alignItems: "flex-start", gap: 20 }}>
          {p.title ? (
            <h2 id={ctx.id("it-h")} className="h2">
              {p.title}
            </h2>
          ) : null}
          <div className={s.prose}>
            <Markdown text={p.body} />
          </div>
          {linked(p.action) ? (
            <Link href={p.action.href} className="btn bs">
              {p.action.label}
            </Link>
          ) : null}
        </div>
      </div>
    </section>
  );
};

const Gallery: SectionComponent<GalleryProps> = ({ props: p, ctx }) => {
  if (!p.images.some((g) => g.image)) return null;
  return (
    <section className="bgp" aria-labelledby={p.title ? ctx.id("gl-h") : undefined} style={{ padding: "clamp(40px, 5vw, 72px) 0" }}>
      <div className="w">
        {p.title ? (
          <h2 id={ctx.id("gl-h")} className={`h2 ${s.title}`}>
            {p.title}
          </h2>
        ) : null}
        <ul className={s.grid} style={{ "--cols": p.columns } as CSSProperties}>
          {p.images
            .filter((g) => g.image)
            .map((g, i) => (
              <li key={i}>
                <figure>
                  <CldImage
                    path={g.image!.path}
                    alt={g.image!.alt}
                    width={g.image!.width}
                    height={g.image!.height}
                    sizes={`(max-width: 760px) 50vw, ${Math.round(1200 / p.columns)}px`}
                    className={s.img}
                  />
                  {g.caption ? <figcaption>{g.caption}</figcaption> : null}
                </figure>
              </li>
            ))}
        </ul>
      </div>
    </section>
  );
};

const Faq: SectionComponent<FaqProps> = ({ props: p, ctx }) => {
  if (!p.items.length) return null;
  return (
    <section className="bgp sec" aria-labelledby={ctx.id("faq-h")}>
      <div className="w">
        <h2 id={ctx.id("faq-h")} className={`h2 ${s.title}`}>
          {p.title}
        </h2>
        <div className={s.faq}>
          {p.items.map((it, i) => (
            <details key={i}>
              <summary>{it.q}</summary>
              <div className={s.prose}>
                <Markdown text={it.a} />
              </div>
            </details>
          ))}
        </div>
      </div>
    </section>
  );
};

const Stats: SectionComponent<StatsProps> = ({ props: p, ctx }) => {
  if (!p.items.length) return null;
  return (
    <section className="bgp sec" aria-labelledby={p.title ? ctx.id("st-h") : undefined} aria-label={p.title ? undefined : "Figures"}>
      <div className="w">
        {p.title ? (
          <h2 id={ctx.id("st-h")} className={`h2 ${s.title}`}>
            {p.title}
          </h2>
        ) : null}
        <ul className={s.stats}>
          {p.items.map((it, i) => (
            <li key={i}>
              <strong>{it.value}</strong>
              <span style={{ color: "var(--ink2)" }}>{it.label}</span>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
};

/** Quotes typed into the section, or, when it has none, every published testimonial from Admin → Testimonials. */
async function quotesFor(items: TestimonialsProps["items"]): Promise<TestimonialsProps["items"]> {
  if (items.length) return items;
  return (await listTestimonials()).map((t) => ({
    quote: t.quote,
    name: t.name,
    role: [t.role, t.company].filter(Boolean).join(", "),
    photo: null,
  }));
}

const Testimonials: SectionComponent<TestimonialsProps> = ({ props: p, ctx }) => {
  const items = p.items;
  if (!items.length) return null;
  return (
    <section className="bgp sec" aria-labelledby={ctx.id("tq-h")}>
      <div className="w">
        <h2 id={ctx.id("tq-h")} className={`h2 ${s.title}`}>
          {p.title}
        </h2>
        <ul className={s.quotes}>
          {items.map((it, i) => (
            <li key={i}>
              <figure>
                <blockquote>{it.quote}</blockquote>
                <figcaption className={s.who}>
                  {it.photo ? <CldImage path={it.photo.path} crop="c_fill,g_face,ar_1:1" alt="" width={96} height={96} style={{ width: 48, height: 48 }} /> : null}
                  <span>
                    <strong style={{ display: "block", color: "var(--ink)" }}>{it.name}</strong>
                    {it.role}
                  </span>
                </figcaption>
              </figure>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
};

const Embed: SectionComponent<EmbedProps> = ({ props: p }) => {
  const src = toEmbedUrl(p.url);
  if (!src) return null;
  return (
    <section className="bgp" style={{ padding: "clamp(40px, 5vw, 72px) 0" }}>
      <div className="w">
        <iframe
          src={src}
          title={p.title || "Embedded content"}
          className={s.frame}
          style={{ aspectRatio: p.ratio }}
          loading="lazy"
          referrerPolicy="strict-origin-when-cross-origin"
          sandbox="allow-scripts allow-same-origin allow-presentation allow-popups"
          allow="fullscreen; picture-in-picture; encrypted-media"
        />
      </div>
    </section>
  );
};

const Spacer: SectionComponent<SpacerProps> = ({ props: p }) => (
  <div aria-hidden="true" className={p.size === "s" ? s["space-s"] : p.size === "l" ? s["space-l"] : s["space-m"]} />
);

/** Pairs a block with the style groups it uses; React dedupes and hoists them into <head>. */
function styled<P>(C: SectionComponent<P>, use: BlockStyleKey[]): SectionComponent<P> {
  const Styled: SectionComponent<P> = (args) => (
    <>
      <BlockStyles use={use} />
      <C {...args} />
    </>
  );
  return Styled;
}

export const renderers: Record<string, SectionComponent<never>> = {
  // Only the uploaded-logo variant uses block classes; the placeholder strip is a shared component.
  logos: ((args) => (args.props.logos.length ? styled(Logos, ["logos"])(args) : Logos(args))) as SectionComponent<LogosProps>,
  testimonial: Testimonial,
  cta: Cta,
  hero: Hero,
  rich_text: styled(RichText, ["title", "prose"]),
  image_text: styled(ImageText, ["split", "img", "prose"]),
  gallery: styled(Gallery, ["title", "grid", "img"]),
  faq: styled(Faq, ["title", "faq", "prose"]),
  stats: styled(Stats, ["title", "stats"]),
  // Data first (the section's own quotes, else Admin → Testimonials), so an empty grid renders nothing.
  testimonials: (async (args) => {
    const items = await quotesFor(args.props.items);
    return items.length ? styled(Testimonials, ["title", "quotes"])({ ...args, props: { ...args.props, items } }) : null;
  }) as SectionComponent<TestimonialsProps>,
  embed: styled(Embed, ["frame"]),
  spacer: styled(Spacer, ["space"]),
};

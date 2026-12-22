import type { CSSProperties } from "react";
import Link from "next/link";
import { CldImage } from "@/components/ui/cld-image";
import { LogoStrip, TestimonialSlot } from "@/components/ui/placeholders";
import { pastel } from "@/components/ui/pastel";
import { SYSTEM_COPY } from "@/lib/copy/system";
import { getSiteSettings } from "@/modules/settings";
import { isSamplePath } from "@/modules/media/samples";
import { listClientMarks, listTestimonials } from "@/modules/showcase";
import { markScale } from "@/modules/showcase/mark-scale";
import s from "./showcase.module.css";

/**
 * "Worked with": a ruled wall of monochrome client marks (a logo from our Cloudinary, else the
 * name as a wordmark). While any mark is a sample (src/modules/media/samples.ts) the wall says so.
 * With no marks it falls back to the labelled placeholder strip, which itself renders nothing
 * when placeholders are off, so the section never shows empty.
 * Items come from /admin/logos; the heading from the page's "Logo strip" section, else /admin/settings.
 * Rendered by that section (src/modules/site/sections/blocks.render.tsx) when it has no logos of its own.
 */
export async function ClientStrip({ title: heading = "", count }: { title?: string; count?: number } = {}) {
  const [marks, settings] = await Promise.all([listClientMarks(), getSiteSettings()]);
  const title = heading || settings.clientLogosTitle || SYSTEM_COPY.clientStripTitle;
  if (!marks.length) return <LogoStrip title={title} count={count} />;
  const samples = marks.some((m) => isSamplePath(m.logo?.path));
  return (
    <section className="bgp" aria-labelledby="cl-h" style={{ padding: "8px 0 clamp(72px, 8vw, 112px)" }}>
      <div className="w">
        <div className={s.head}>
          <h2 id="cl-h" className={s.title}>
            {title}
          </h2>
          {samples ? <span className={s.note}>{SYSTEM_COPY.clientStripSampleNote}</span> : null}
        </div>
        <ul className={s.wall}>
          {marks.map((m) => {
            const mark = m.logo ? (
              <CldImage
                path={m.logo.path}
                alt={m.logo.alt || m.name}
                width={m.logo.width}
                height={m.logo.height}
                sizes="(max-width: 640px) 30vw, 200px"
                className={s.img}
                style={{ "--s": markScale(m.logo.width, m.logo.height) } as CSSProperties}
              />
            ) : (
              <span className={s.word}>{m.name}</span>
            );
            return (
              <li key={m.name} className={s.cell}>
                {m.href ? (
                  <Link href={m.href} className={s.link} aria-label={m.logo ? undefined : `${m.name} case study`}>
                    {mark}
                  </Link>
                ) : (
                  mark
                )}
              </li>
            );
          })}
        </ul>
      </div>
    </section>
  );
}

/** The featured published testimonial, word for word; else the labelled slot (previews only). */
export async function TestimonialSection() {
  const [t] = await listTestimonials();
  if (!t) return <TestimonialSlot />;
  const byline = [t.role, t.company].filter(Boolean).join(", ") || t.project;
  return (
    <section className="bgp sec" aria-label={SYSTEM_COPY.testimonialLabel}>
      <div className="w">
        <figure className="qt pastel rv" style={pastel(1)}>
          <span className="qm" aria-hidden="true">
            &ldquo;
          </span>
          <div style={{ display: "flex", flexDirection: "column", alignItems: "flex-start", gap: 32 }}>
            <blockquote
              className="d"
              style={{ margin: 0, fontWeight: 700, fontSize: "clamp(24px, 3vw, 44px)", lineHeight: 1.15, letterSpacing: "-0.03em", maxWidth: "28ch", whiteSpace: "pre-line" }}
            >
              {t.quote}
            </blockquote>
            <figcaption>
              <strong style={{ display: "block", fontSize: 18 }}>{t.name}</strong>
              {byline ? <span style={{ color: "var(--ink2)" }}>{byline}</span> : null}
            </figcaption>
          </div>
        </figure>
      </div>
    </section>
  );
}

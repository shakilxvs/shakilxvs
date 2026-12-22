import Link from "next/link";
import { CldImage } from "@/components/ui/cld-image";
import { LogoStrip, TestimonialSlot } from "@/components/ui/placeholders";
import { pastel } from "@/components/ui/pastel";
import { SYSTEM_COPY } from "@/lib/copy/system";
import { getSiteSettings } from "@/modules/settings";
import { listClientMarks, listTestimonials } from "@/modules/showcase";

/**
 * "Worked with": real case-study clients, as monochrome wordmarks (or their real logo when it is
 * in our Cloudinary). With no marks it falls back to the labelled placeholder strip, which itself
 * renders nothing when placeholders are off, so the section never shows empty.
 * Items come from /admin/logos; the heading from the page's "Logo strip" section, else /admin/settings.
 * Rendered by that section (src/modules/site/sections/blocks.render.tsx) when it has no logos of its own.
 */
export async function ClientStrip({ title: heading = "", count }: { title?: string; count?: number } = {}) {
  const [marks, settings] = await Promise.all([listClientMarks(), getSiteSettings()]);
  const title = heading || settings.clientLogosTitle || SYSTEM_COPY.clientStripTitle;
  if (!marks.length) return <LogoStrip title={title} count={count} />;
  return (
    <section className="bgp" aria-labelledby="cl-h" style={{ padding: "8px 0 clamp(72px, 8vw, 112px)" }}>
      <div className="w">
        <h2 id="cl-h" className="d" style={{ margin: "0 0 20px", fontSize: 18, fontWeight: 700, color: "var(--ink2)" }}>
          {title}
        </h2>
        <ul className="cmk">
          {marks.map((m) => {
            const mark = m.logo ? (
              <CldImage path={m.logo.path} alt={m.logo.alt || m.name} width={m.logo.width} height={m.logo.height} sizes="160px" className="cmk-img" />
            ) : (
              <span className="cmk-word">{m.name}</span>
            );
            return (
              <li key={m.name}>
                {m.href ? (
                  <Link href={m.href} className="cmk-a" aria-label={m.logo ? undefined : `${m.name} case study`}>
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

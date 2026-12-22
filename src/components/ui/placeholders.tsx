import { getShowPlaceholders } from "@/modules/settings";
import { pastel } from "./pastel";

/*
 * Labelled placeholder slots, retired: getShowPlaceholders() is always false, so these render
 * nothing on any deployment. Never fill them with invented names or quotes.
 */

export async function LogoStrip({ count = 8, title = "Trusted by" }: { count?: number; title?: string }) {
  if (!(await getShowPlaceholders())) return null;
  return (
    <section className="bgp" aria-labelledby="logos-h" style={{ padding: "8px 0 clamp(72px, 8vw, 112px)" }}>
      <div className="w">
        <h2 id="logos-h" className="d" style={{ margin: "0 0 20px", fontSize: 18, fontWeight: 700, color: "var(--ink2)" }}>
          {title}
        </h2>
        <ul className="lgs">
          {Array.from({ length: count }, (_, i) => (
            <li key={i} className="logoslot">
              [Client logo]
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}

export async function TestimonialSlot() {
  if (!(await getShowPlaceholders())) return null;
  return (
    <section className="bgp sec" aria-label="Client testimonial">
      <div className="w">
        <figure className="qt pastel rv" style={pastel(1)}>
          <span className="qm" aria-hidden="true">
            &ldquo;
          </span>
          <div style={{ display: "flex", flexDirection: "column", alignItems: "flex-start", gap: 32 }}>
            <span className="tag" style={{ background: "var(--surface)" }}>
              Placeholder, use only with written permission
            </span>
            <blockquote
              className="d"
              style={{ margin: 0, fontWeight: 700, fontSize: "clamp(28px, 3.4vw, 50px)", lineHeight: 1.12, letterSpacing: "-0.04em", maxWidth: "24ch" }}
            >
              [Approved testimonial, one or two short sentences.]
            </blockquote>
            <figcaption style={{ display: "flex", alignItems: "center", gap: 16, flexWrap: "wrap" }}>
              <span className="ph" style={{ width: 56, height: 56, borderRadius: "50%", fontSize: 11, padding: 4 }}>
                Photo
              </span>
              <span>
                <strong style={{ display: "block", fontSize: 18 }}>[Client name]</strong>
                <span style={{ color: "var(--ink2)" }}>[Role, Company]</span>
              </span>
              <span className="logoslot" style={{ minHeight: 56, minWidth: 150, marginLeft: 8 }}>
                [Client logo]
              </span>
            </figcaption>
          </div>
        </figure>
      </div>
    </section>
  );
}

/**
 * Where a photo is missing: a plain tinted panel that keeps the layout, with no label, icon or
 * "placeholder" wording (public pages never show a placeholder mark). `label` names the photo
 * for the code reader only.
 */
export function PhotoSlot({ ratio = "4 / 5", className = "" }: { label?: string; ratio?: string; className?: string }) {
  return <div className={className || undefined} style={{ aspectRatio: ratio, background: "var(--bg2)", borderRadius: "var(--r3)" }} aria-hidden="true" />;
}

/** Small "draft" / "sample" marker for copy the owner still has to write or approve. */
export async function DraftTag({ children = "Draft copy for Shakil to edit" }: { children?: string }) {
  if (!(await getShowPlaceholders())) return null;
  return <span className="tag">{children}</span>;
}

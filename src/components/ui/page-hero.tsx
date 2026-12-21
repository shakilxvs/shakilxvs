import type { ReactNode } from "react";

type Props = {
  id?: string;
  kicker?: string;
  title: string;
  lead?: ReactNode;
  children?: ReactNode;
  /** Splits the title into revealed lines; pass the lines when the break matters. */
  lines?: string[];
  maxWidth?: string;
};

/** Top-of-page heading block shared by inner pages: kicker, H1 (line reveal), lead, actions. */
export function PageHero({ id = "page-h", kicker, title, lead, children, lines, maxWidth = "14ch" }: Props) {
  const parts = lines ?? [title];
  return (
    <section className="bgp" aria-labelledby={id} style={{ padding: "clamp(48px, 6vw, 88px) 0 clamp(40px, 5vw, 72px)" }}>
      <div className="w" style={{ display: "flex", flexDirection: "column", alignItems: "flex-start", gap: 24 }}>
        {kicker ? <span className="kicker">{kicker}</span> : null}
        <h1 id={id} className="h1" style={{ maxWidth }} aria-label={lines ? title : undefined}>
          {parts.map((line) => (
            <span key={line} className="lnw" aria-hidden={lines ? true : undefined}>
              <span className="ln">{line}</span>
            </span>
          ))}
        </h1>
        {lead ? <div className="lead" style={{ fontSize: "clamp(18px, 1.5vw, 21px)" }}>{lead}</div> : null}
        {children}
      </div>
    </section>
  );
}

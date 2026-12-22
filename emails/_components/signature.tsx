import { Column, Hr, Img, Link, Row, Section, Text } from "@react-email/components";
import { Fragment } from "react";
import { brand } from "./brand";

/** A saved signature, as emails show it (Admin → Email → Signatures). */
export type EmailSignature = {
  fullName: string;
  title: string;
  company: string;
  /** Photo or logo from the media library. */
  imageUrl: string;
  imageShape: "round" | "square";
  phone: string;
  email: string;
  website: string;
  links: { label: string; href: string }[];
  socials: { label: string; href: string }[];
};

const host = (url: string) => url.replace(/^https?:\/\//, "").replace(/\/$/, "");
const small = { margin: 0, color: brand.muted, fontSize: "13px", lineHeight: "20px" } as const;
const quietLink = { color: brand.muted, textDecoration: "none" } as const;

/** The signature block under a letter: a short hairline, optional picture, name, role and ways to reach you. */
export function SignatureBlock({ signature: s }: { signature: EmailSignature }) {
  const contact = [
    s.phone ? { label: s.phone, href: `tel:${s.phone.replace(/[^0-9+]/g, "")}` } : null,
    s.email ? { label: s.email, href: `mailto:${s.email}` } : null,
    s.website ? { label: host(s.website), href: s.website } : null,
  ].filter((x): x is { label: string; href: string } => Boolean(x));
  const role = [s.title, s.company].filter(Boolean).join(", ");
  const size = 48;
  return (
    <Section style={{ paddingTop: "16px" }}>
      <Hr className="sx-rule" data-skip-in-text="true" style={{ border: "none", borderTop: `1px solid ${brand.line}`, width: "48px", margin: "0 0 14px" }} />
      <Row>
        {s.imageUrl ? (
          <Column style={{ width: `${size + 16}px`, verticalAlign: "top" }}>
            <Img
              src={s.imageUrl}
              width={String(size)}
              height={String(size)}
              alt={s.fullName}
              style={{ display: "block", borderRadius: s.imageShape === "round" ? "50%" : "12px", objectFit: "cover" }}
            />
          </Column>
        ) : null}
        <Column style={{ verticalAlign: "top" }}>
          <Text className="sx-ink" style={{ margin: 0, color: brand.ink, fontSize: "15px", lineHeight: "22px", fontWeight: 700 }}>
            {s.fullName}
          </Text>
          {role ? (
            <Text className="sx-muted" style={small}>
              {role}
            </Text>
          ) : null}
          {contact.length ? (
            <Text className="sx-muted" style={{ ...small, marginTop: "6px" }}>
              {contact.map((c, i) => (
                <Fragment key={c.href}>
                  {i ? <br /> : null}
                  <Link href={c.href} className="sx-muted" style={quietLink}>
                    {c.label}
                  </Link>
                </Fragment>
              ))}
            </Text>
          ) : null}
          {s.links.length || s.socials.length ? (
            <Text style={{ ...small, marginTop: "8px" }}>
              {[...s.links, ...s.socials].map((l, i) => (
                <Fragment key={`${l.href}-${i}`}>
                  {i ? " · " : null}
                  <Link href={l.href} className="sx-link" style={{ color: brand.violet, textDecoration: "none" }}>
                    {l.label}
                  </Link>
                </Fragment>
              ))}
            </Text>
          ) : null}
        </Column>
      </Row>
    </Section>
  );
}

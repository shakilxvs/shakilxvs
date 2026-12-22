import {
  Body,
  Button,
  Column,
  Container,
  Head,
  Heading,
  Hr,
  Html,
  Img,
  Link,
  Preview,
  Row,
  Section,
  Text,
} from "@react-email/components";
import { Fragment, type ReactNode } from "react";
import { brand, DARK_CSS, emailBrand, MOBILE_CSS, fontStack, logoUrl, siteOrigin } from "./brand";
import { copyFor, defineCopy } from "./copy";

/** The footer and button-fallback words every email shares (Email → Templates → Shared footer). */
export const LAYOUT_COPY = defineCopy({
  unsubscribe_before: { label: "Before the unsubscribe link", default: "Don't want these?", hint: "Announcements only." },
  unsubscribe: { label: "Unsubscribe link", default: "Unsubscribe" },
  unsubscribe_after: { label: "After the unsubscribe link", default: ". It takes one click." },
  privacy: { label: "Privacy link", default: "Privacy" },
  raw_link: { label: "Under a button", default: "If the button doesn't work, paste this link into your browser:" },
  footer_extra: { label: "Extra footer line", default: "", hint: "Shown in every email, above the company name. Empty = none.", multiline: true },
  // Footer lines from Settings and Site → Contact. Off hides the line in emails only, never on the website.
  show_tagline: { label: "Tagline", default: "on", kind: "switch", hint: "The line after the company name." },
  show_address: { label: "Address", default: "on", kind: "switch", hint: "City, country and address lines." },
  show_email: { label: "Contact email", default: "on", kind: "switch" },
  show_phone: { label: "Phone", default: "on", kind: "switch" },
  show_socials: { label: "Social links", default: "on", kind: "switch" },
});

const layoutText = () => copyFor("_layout", LAYOUT_COPY);

type LayoutProps = {
  /** Inbox preview line (the preheader, shown after the subject). Empty hides it. */
  preview: string;
  /** Big title inside the card. Letters written in the composer have none. */
  heading?: string;
  children: ReactNode;
  /** Optional extra line in the footer, e.g. why the reader got this email. */
  footerNote?: string;
  /** One-click unsubscribe page (broadcasts). Shown as a footer link. */
  unsubscribeUrl?: string;
};

const footerLink = { color: brand.muted, textDecoration: "underline" } as const;

/**
 * Shared frame for every shakilxvs email: the logo lock-up, a white card on paper, and a footer
 * with the company's details and social links (from the site settings, see setEmailBrand).
 * Tables only, inline styles, 600px column: Gmail, Outlook and Apple Mail all keep it intact.
 */
export function EmailLayout({ preview, heading, children, footerNote, unsubscribeUrl }: LayoutProps) {
  const origin = siteOrigin();
  const b = emailBrand();
  const host = origin.replace(/^https?:\/\//, "");
  const t = layoutText();
  const extra = t("footer_extra");
  return (
    <Html lang="en" dir="ltr">
      <Head>
        <meta name="color-scheme" content="light dark" />
        <meta name="supported-color-schemes" content="light dark" />
        <meta name="x-apple-disable-message-reformatting" />
        <style dangerouslySetInnerHTML={{ __html: DARK_CSS + MOBILE_CSS }} />
      </Head>
      <Body className="sx-body" style={{ backgroundColor: brand.paper, margin: 0, padding: "32px 0", fontFamily: fontStack }}>
        {preview ? <Preview>{preview}</Preview> : null}
        <Container className="sx-wrap" style={{ maxWidth: "600px", padding: "0 16px" }}>
          <Section style={{ paddingBottom: "18px" }}>
            <Row>
              <Column style={{ width: "44px", verticalAlign: "middle" }}>
                <Link href={origin} data-skip-in-text="true">
                  <Img src={logoUrl()} width="36" height="36" alt={`${b.company} home`} style={{ borderRadius: "9px", display: "block" }} />
                </Link>
              </Column>
              <Column style={{ verticalAlign: "middle" }}>
                <Text className="sx-ink" style={{ margin: 0, color: brand.ink, fontSize: "18px", lineHeight: "22px", fontWeight: 700, letterSpacing: "-0.02em" }}>
                  {b.company}
                </Text>
              </Column>
              <Column style={{ verticalAlign: "middle", textAlign: "right" }}>
                <Link href={origin} className="sx-muted" data-skip-in-text="true" style={{ color: brand.muted, fontSize: "13px", textDecoration: "none" }}>
                  {host}
                </Link>
              </Column>
            </Row>
          </Section>
          <Section
            className="sx-card sx-pad"
            style={{
              backgroundColor: brand.white,
              border: `1px solid ${brand.line}`,
              borderRadius: "16px",
              padding: "36px 36px 32px",
            }}
          >
            {heading ? (
              <>
                <Hr
                  data-skip-in-text="true"
                  style={{ border: "none", borderTop: `3px solid ${brand.violet}`, width: "40px", margin: "0 0 20px" }}
                />
                <Heading
                  as="h1"
                  className="sx-ink"
                  style={{ margin: "0 0 18px", color: brand.ink, fontSize: "24px", lineHeight: "31px", fontWeight: 700, letterSpacing: "-0.01em" }}
                >
                  {heading}
                </Heading>
              </>
            ) : null}
            {children}
          </Section>
          <Section style={{ padding: "24px 8px 0" }}>
            {footerNote ? <Small>{footerNote}</Small> : null}
            {unsubscribeUrl ? (
              <Small>
                {t("unsubscribe_before")}{" "}
                <Link href={unsubscribeUrl} className="sx-muted" style={footerLink}>
                  {t("unsubscribe")}
                </Link>
                {t("unsubscribe_after")}
              </Small>
            ) : null}
            {extra ? <Small>{lines(extra.split(/\r?\n/))}</Small> : null}
            <Text className="sx-ink" style={{ margin: "10px 0 2px", color: brand.ink, fontSize: "13px", lineHeight: "20px", fontWeight: 600 }}>
              {b.company}
              {b.tagline ? <span className="sx-muted" style={{ color: brand.muted, fontWeight: 400 }}>{` · ${b.tagline}`}</span> : null}
            </Text>
            {b.addressLines.length ? <Small>{lines(b.addressLines)}</Small> : null}
            {b.phone || b.email ? (
              <Small>
                {b.phone ? (
                  <Link href={`tel:${b.phone.replace(/[^0-9+]/g, "")}`} className="sx-muted" style={{ color: brand.muted, textDecoration: "none" }}>
                    {b.phone}
                  </Link>
                ) : null}
                {b.phone && b.email ? "   " : null}
                {b.email ? (
                  <Link href={`mailto:${b.email}`} className="sx-muted" style={{ color: brand.muted, textDecoration: "none" }}>
                    {b.email}
                  </Link>
                ) : null}
              </Small>
            ) : null}
            {b.socials.length ? (
              <Text style={{ margin: "8px 0 8px", fontSize: "13px", lineHeight: "20px" }}>
                {b.socials.map((s, i) => (
                  <Fragment key={s.href}>
                    {i > 0 ? <span style={{ color: brand.line }}>{"   "}</span> : null}
                    <Link href={s.href} className="sx-link" style={{ color: brand.violet, textDecoration: "none", fontWeight: 600 }}>
                      {s.label}
                    </Link>
                  </Fragment>
                ))}
              </Text>
            ) : null}
            <Small>
              <Link href={origin} className="sx-muted" style={footerLink}>
                {host}
              </Link>
              {"   "}
              <Link href={`${origin}/privacy`} className="sx-muted" style={footerLink}>
                {t("privacy")}
              </Link>
            </Small>
          </Section>
        </Container>
      </Body>
    </Html>
  );
}

function lines(items: readonly string[]) {
  return items.map((line, i) => (
    <Fragment key={i}>
      {i > 0 ? <br /> : null}
      {line}
    </Fragment>
  ));
}

export function P({ children }: { children: ReactNode }) {
  return (
    <Text className="sx-ink" style={{ margin: "0 0 16px", color: brand.ink, fontSize: "15px", lineHeight: "24px" }}>
      {children}
    </Text>
  );
}

export function Small({ children }: { children: ReactNode }) {
  return (
    <Text className="sx-muted" style={{ margin: "0 0 8px", color: brand.muted, fontSize: "13px", lineHeight: "20px" }}>
      {children}
    </Text>
  );
}

/** Primary call to action. Always followed in the text by the raw link for clients that block buttons. */
export function Cta({ href, children }: { href: string; children: string }) {
  return (
    <Section style={{ margin: "8px 0 20px" }}>
      <Button
        href={href}
        className="sx-btn"
        style={{
          backgroundColor: brand.violet,
          color: brand.white,
          borderRadius: "10px",
          padding: "12px 20px",
          fontSize: "15px",
          fontWeight: 600,
          textDecoration: "none",
          boxSizing: "border-box",
          display: "inline-block",
        }}
      >
        {children}
      </Button>
    </Section>
  );
}

/** "Or paste this link" fallback under a button. */
export function RawLink({ href }: { href: string }) {
  return (
    <Small>
      {layoutText()("raw_link")}{" "}
      <Link href={href} className="sx-link" style={{ color: brand.violet, wordBreak: "break-all" }}>
        {href}
      </Link>
    </Small>
  );
}

/** Label/value facts (invoice number, role, date) in a tinted panel. */
export function Facts({ items }: { items: ReadonlyArray<readonly [label: string, value: string | undefined]> }) {
  const shown = items.filter((i): i is readonly [string, string] => Boolean(i[1]));
  if (shown.length === 0) return null;
  return (
    <Section className="sx-tint" style={{ backgroundColor: brand.tint, borderRadius: "10px", padding: "14px 16px", margin: "4px 0 20px" }}>
      {shown.map(([label, value]) => (
        <Row key={label}>
          <Column style={{ width: "38%", verticalAlign: "top", padding: "4px 0" }}>
            <Text className="sx-muted" style={{ margin: 0, color: brand.muted, fontSize: "13px", lineHeight: "20px" }}>
              {label}
            </Text>
          </Column>
          <Column style={{ verticalAlign: "top", padding: "4px 0" }}>
            <Text className="sx-ink" style={{ margin: 0, color: brand.ink, fontSize: "14px", lineHeight: "20px", fontWeight: 600 }}>
              {value}
            </Text>
          </Column>
        </Row>
      ))}
    </Section>
  );
}

/** Quoted free text written by someone else (an inquiry message, an admin note). */
export function Quote({ children }: { children: string }) {
  return (
    <Section style={{ borderLeft: `3px solid ${brand.violet}`, padding: "2px 0 2px 14px", margin: "0 0 20px" }}>
      <Text className="sx-ink" style={{ margin: 0, color: brand.ink, fontSize: "14px", lineHeight: "22px", whiteSpace: "pre-wrap" }}>
        {children.split("\n").map((line, i) => (
          <Fragment key={i}>
            {i > 0 ? <br /> : null}
            {line}
          </Fragment>
        ))}
      </Text>
    </Section>
  );
}

export function Divider() {
  return <Hr className="sx-rule" style={{ border: "none", borderTop: `1px solid ${brand.line}`, margin: "8px 0 20px" }} />;
}

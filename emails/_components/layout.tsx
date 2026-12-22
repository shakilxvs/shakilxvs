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
import { brand, DARK_CSS, fontStack, logoUrl, siteOrigin } from "./brand";

type LayoutProps = {
  /** Inbox preview line (shown after the subject). */
  preview: string;
  heading: string;
  children: ReactNode;
  /** Optional extra line in the footer, e.g. why the reader got this email. */
  footerNote?: string;
  /** One-click unsubscribe page (broadcasts). Shown as a footer link. */
  unsubscribeUrl?: string;
};

/** Shared frame for every shakilxvs email: logo, white card on paper, quiet footer. */
export function EmailLayout({ preview, heading, children, footerNote, unsubscribeUrl }: LayoutProps) {
  const origin = siteOrigin();
  return (
    <Html lang="en" dir="ltr">
      <Head>
        <meta name="color-scheme" content="light dark" />
        <meta name="supported-color-schemes" content="light dark" />
        <style dangerouslySetInnerHTML={{ __html: DARK_CSS }} />
      </Head>
      <Body className="sx-body" style={{ backgroundColor: brand.paper, margin: 0, padding: "32px 0", fontFamily: fontStack }}>
        <Preview>{preview}</Preview>
        <Container style={{ maxWidth: "560px", padding: "0 16px" }}>
          <Section style={{ paddingBottom: "20px" }}>
            <Row>
              <Column style={{ width: "40px", verticalAlign: "middle" }}>
                <Link href={origin} data-skip-in-text="true">
                  <Img src={logoUrl()} width="36" height="36" alt="shakilxvs home" style={{ borderRadius: "8px" }} />
                </Link>
              </Column>
              <Column style={{ verticalAlign: "middle", paddingLeft: "10px" }}>
                <Text className="sx-ink" style={{ margin: 0, color: brand.ink, fontSize: "17px", fontWeight: 600, letterSpacing: "-0.01em" }}>
                  shakilxvs
                </Text>
              </Column>
            </Row>
          </Section>
          <Section
            className="sx-card"
            style={{
              backgroundColor: brand.white,
              border: `1px solid ${brand.line}`,
              borderRadius: "14px",
              padding: "32px 28px",
            }}
          >
            <Hr
              data-skip-in-text="true"
              style={{ border: "none", borderTop: `3px solid ${brand.violet}`, width: "40px", margin: "0 0 20px" }}
            />
            <Heading
              as="h1"
              className="sx-ink"
              style={{ margin: "0 0 16px", color: brand.ink, fontSize: "22px", lineHeight: "30px", fontWeight: 600 }}
            >
              {heading}
            </Heading>
            {children}
          </Section>
          <Section style={{ padding: "20px 4px 0" }}>
            {footerNote ? <Small>{footerNote}</Small> : null}
            {unsubscribeUrl ? (
              <Small>
                Don&apos;t want these?{" "}
                <Link href={unsubscribeUrl} className="sx-muted" style={{ color: brand.muted, textDecoration: "underline" }}>
                  Unsubscribe
                </Link>
                . It takes one click.
              </Small>
            ) : null}
            <Small>
              shakilxvs · A product and technology studio ·{" "}
              <Link href={origin} className="sx-muted" style={{ color: brand.muted, textDecoration: "underline" }}>
                {origin.replace(/^https?:\/\//, "")}
              </Link>
            </Small>
          </Section>
        </Container>
      </Body>
    </Html>
  );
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
      If the button doesn&apos;t work, paste this link into your browser:{" "}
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

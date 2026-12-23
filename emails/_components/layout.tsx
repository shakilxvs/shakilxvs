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
import { SITE } from "../../src/lib/site";

/** The footer, sign-off and button-fallback words every email shares (Email → Templates → Shared footer). */
export const LAYOUT_COPY = defineCopy({
  signoff_greeting: { label: "Sign-off", default: "Best regards,", hint: "The line before the name at the end of every email." },
  signoff_name: { label: "Signed by", default: "Shakil" },
  signoff_handle: { label: "Handle under the name", default: SITE.handle, hint: "Empty = none." },
  unsubscribe_before: { label: "Before the unsubscribe link", default: "", hint: "Announcements only. Empty = none." },
  unsubscribe: { label: "Unsubscribe link", default: "Unsubscribe" },
  unsubscribe_after: { label: "After the unsubscribe link", default: "", hint: "Announcements only. Empty = none." },
  privacy: { label: "Privacy link", default: "Privacy" },
  raw_link: { label: "Under a button", default: "If the button doesn't work, paste this link into your browser:" },
  footer_extra: { label: "Extra footer line", default: "", hint: "Shown in every email, in the small text at the bottom. Empty = none.", multiline: true },
  // Footer lines from Settings and Site → Contact. Off hides the line in emails only, never on the website.
  // The footer is the reason line, the contact email and Privacy unless the owner turns more on.
  show_tagline: { label: "Tagline", default: "off", kind: "switch", hint: "Company name and tagline." },
  show_address: { label: "Address", default: "off", kind: "switch", hint: "City, country and address lines." },
  show_email: { label: "Contact email", default: "on", kind: "switch" },
  show_phone: { label: "Phone", default: "off", kind: "switch" },
  show_socials: { label: "Social links", default: "off", kind: "switch" },
});

const layoutText = () => copyFor("_layout", LAYOUT_COPY);

type LayoutProps = {
  /** Inbox preview line (the preheader, shown after the subject). Empty hides it. */
  preview: string;
  /** A short title above the text. Letters written in the composer have none. */
  heading?: string;
  children: ReactNode;
  /** Optional extra line in the footer, e.g. why the reader got this email. */
  footerNote?: string;
  /** One-click unsubscribe page (broadcasts). Shown as a footer link. */
  unsubscribeUrl?: string;
  /**
   * The sign-off at the end: a short line, "Best regards,", the name and the handle (Shared
   * footer). Off only for letters that carry their own saved signature.
   */
  signoff?: boolean;
  /** A small line drawing above the heading, wherever one suits the email (one at most). */
  illustration?: Illustration;
};

/** Original line art, drawn in emails/illustrations/*.svg and served as 2x PNG (email clients don't show SVG). */
export const ILLUSTRATIONS = {
  applied: "An envelope with a letter and a tick",
  applicant: "A person next to an application form",
  shortlisted: "A checklist with a star",
  interview: "A calendar with a clock",
  offer: "A signed letter and a pen",
  welcome: "An open door",
  review: "A speech bubble with three stars",
  "review-received": "A rosette with a star",
  payment: "A receipt with a tick",
  invoice: "An invoice with a coin",
  order: "A shopping bag with a tag",
  shipped: "A parcel on its way",
  inquiry: "Two speech bubbles",
  shield: "A shield with a tick",
  signin: "A laptop with a padlock",
  key: "A key",
  link: "An envelope with a key",
  subscribe: "An envelope with a tick",
  sent: "A paper plane",
  reviewing: "A document under a magnifying glass",
  upload: "A document with an upload arrow",
  reminder: "A bell",
  portal: "A browser window",
  team: "Two people",
  profile: "A profile card",
  "profile-approved": "A profile card with a tick",
  download: "A download arrow",
  "on-hold": "An hourglass",
  seedling: "A seedling in a pot",
} as const;
export type Illustration = keyof typeof ILLUSTRATIONS;

const muted = { color: brand.muted, textDecoration: "none" } as const;
const mutedLink = { color: brand.muted, textDecoration: "underline" } as const;

/**
 * Shared frame for every shakilxvs email, written like a plain letter: the logo mark and name at
 * the top, the text on a white page (no card, no panels), a short sign-off, and a small grey
 * footer with why the reader got it, the company's details (from the site settings, less the
 * lines switched off) and Unsubscribe · Privacy. Tables only, inline styles, 600px column, dark
 * mode by class: Gmail, Outlook and Apple Mail all keep it intact.
 */
export function EmailLayout({ preview, heading, children, footerNote, unsubscribeUrl, signoff = true, illustration }: LayoutProps) {
  const origin = siteOrigin();
  const t = layoutText();
  // The footer switches (saved, or their defaults), so every path renders the same footer.
  const on = (k: "show_tagline" | "show_address" | "show_email" | "show_phone" | "show_socials") => t(k) !== "off";
  const site = emailBrand();
  const b = {
    ...site,
    tagline: on("show_tagline") ? site.tagline : "",
    addressLines: on("show_address") ? site.addressLines : [],
    email: on("show_email") ? site.email : "",
    phone: on("show_phone") ? site.phone : "",
    socials: on("show_socials") ? site.socials : [],
  };
  const extra = t("footer_extra");
  const contact = [
    b.phone ? (
      <Link key="phone" href={`tel:${b.phone.replace(/[^0-9+]/g, "")}`} className="sx-muted" style={muted}>
        {b.phone}
      </Link>
    ) : null,
    b.email ? (
      <Link key="email" href={`mailto:${b.email}`} className="sx-muted" style={muted}>
        {b.email}
      </Link>
    ) : null,
  ].filter(Boolean);
  return (
    <Html lang="en" dir="ltr">
      <Head>
        <meta name="color-scheme" content="light dark" />
        <meta name="supported-color-schemes" content="light dark" />
        <meta name="x-apple-disable-message-reformatting" />
        <style dangerouslySetInnerHTML={{ __html: DARK_CSS + MOBILE_CSS }} />
      </Head>
      <Body className="sx-body" style={{ backgroundColor: brand.white, margin: 0, padding: "32px 0 40px", fontFamily: fontStack }}>
        {preview ? <Preview>{preview}</Preview> : null}
        <Container className="sx-wrap" style={{ maxWidth: "600px", padding: "0 24px" }}>
          <Section style={{ paddingBottom: "28px" }}>
            <Row>
              <Column style={{ width: "36px", verticalAlign: "middle" }}>
                <Link href={origin} data-skip-in-text="true">
                  <Img src={logoUrl()} width="26" height="26" alt={`${b.company} home`} style={{ borderRadius: "6px", display: "block" }} />
                </Link>
              </Column>
              <Column style={{ verticalAlign: "middle" }}>
                <Text className="sx-ink" style={{ margin: 0, color: brand.ink, fontSize: "17px", lineHeight: "22px", fontWeight: 700, letterSpacing: "-0.01em" }}>
                  {b.company}
                </Text>
              </Column>
            </Row>
          </Section>
          {illustration ? (
            <Img
              src={`${origin}/email/illus/${illustration}.png`}
              width="200"
              height="140"
              alt={ILLUSTRATIONS[illustration]}
              data-skip-in-text="true"
              style={{ display: "block", margin: "0 0 20px", border: 0 }}
            />
          ) : null}
          {heading ? (
            <Heading as="h1" className="sx-ink" style={{ margin: "0 0 16px", color: brand.ink, fontSize: "20px", lineHeight: "28px", fontWeight: 700 }}>
              {heading}
            </Heading>
          ) : null}
          {children}
          {signoff ? (
            <Section style={{ paddingTop: "16px" }}>
              <Hr className="sx-rule" data-skip-in-text="true" style={{ border: "none", borderTop: `1px solid ${brand.line}`, width: "48px", margin: "0 0 14px" }} />
              <Text className="sx-ink" style={{ margin: 0, color: brand.ink, fontSize: "16px", lineHeight: "24px" }}>
                {t("signoff_greeting")}
              </Text>
              <Text className="sx-ink" style={{ margin: 0, color: brand.ink, fontSize: "16px", lineHeight: "24px", fontWeight: 700 }}>
                {t("signoff_name")}
              </Text>
              {t("signoff_handle") ? (
                <Text className="sx-muted" style={{ margin: 0, color: brand.muted, fontSize: "15px", lineHeight: "22px" }}>
                  {t("signoff_handle")}
                </Text>
              ) : null}
            </Section>
          ) : null}
          <Section style={{ paddingTop: "32px" }}>
            {footerNote ? <Small>{footerNote}</Small> : null}
            {extra ? <Small>{lines(extra.split(/\r?\n/))}</Small> : null}
            {b.tagline ? <Small>{`${b.company} · ${b.tagline}`}</Small> : null}
            {b.addressLines.length || contact.length ? (
              <Small>{join([...(b.addressLines.length ? [b.addressLines.join(", ")] : []), ...contact])}</Small>
            ) : null}
            {b.socials.length ? (
              <Small>
                {join(
                  b.socials.map((s) => (
                    <Link key={s.href} href={s.href} className="sx-muted" style={muted}>
                      {s.label}
                    </Link>
                  )),
                )}
              </Small>
            ) : null}
            <Small>
              {join([
                unsubscribeUrl ? (
                  <Fragment key="unsubscribe">
                    {t("unsubscribe_before") ? `${t("unsubscribe_before")} ` : null}
                    <Link href={unsubscribeUrl} className="sx-muted" style={mutedLink}>
                      {t("unsubscribe")}
                    </Link>
                    {t("unsubscribe_after")}
                  </Fragment>
                ) : null,
                <Link key="privacy" href={`${origin}/privacy`} className="sx-muted" style={mutedLink}>
                  {t("privacy")}
                </Link>,
              ].filter(Boolean))}
            </Small>
          </Section>
        </Container>
      </Body>
    </Html>
  );
}

/** Pieces separated by a middle dot. */
function join(items: ReactNode[]) {
  return items.map((item, i) => (
    <Fragment key={i}>
      {i > 0 ? " · " : null}
      {item}
    </Fragment>
  ));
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
    <Text className="sx-ink" style={{ margin: "0 0 16px", color: brand.ink, fontSize: "16px", lineHeight: "26px" }}>
      {children}
    </Text>
  );
}

export function Small({ children }: { children: ReactNode }) {
  return (
    <Text className="sx-muted" style={{ margin: "0 0 4px", color: brand.muted, fontSize: "13px", lineHeight: "20px" }}>
      {children}
    </Text>
  );
}

/** The email's one action, as a single solid button. Always followed by the raw link for clients that block buttons. */
export function Cta({ href, children }: { href: string; children: string }) {
  return (
    <Section style={{ margin: "6px 0 18px" }}>
      <Button
        href={href}
        className="sx-btn"
        style={{
          backgroundColor: brand.violet,
          color: brand.white,
          borderRadius: "6px",
          padding: "12px 22px",
          fontSize: "15px",
          lineHeight: "20px",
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
    <Text className="sx-muted" style={{ margin: "0 0 16px", color: brand.muted, fontSize: "13px", lineHeight: "20px" }}>
      {layoutText()("raw_link")}{" "}
      <Link href={href} className="sx-link" style={{ color: brand.violet, wordBreak: "break-all" }}>
        {href}
      </Link>
    </Text>
  );
}

/** Label/value facts (invoice number, role, date) as plain "Label: value" lines: no box, no tint. */
export function Facts({ items }: { items: ReadonlyArray<readonly [label: string, value: string | undefined]> }) {
  const shown = items.filter((i): i is readonly [string, string] => Boolean(i[1]));
  if (shown.length === 0) return null;
  return (
    <Text className="sx-ink" style={{ margin: "0 0 16px", color: brand.ink, fontSize: "16px", lineHeight: "26px" }}>
      {shown.map(([label, value], i) => (
        <Fragment key={label}>
          {i > 0 ? <br /> : null}
          <span className="sx-muted" style={{ color: brand.muted }}>{`${label}:`}</span> {value}
        </Fragment>
      ))}
    </Text>
  );
}

/** Quoted free text written by someone else (an inquiry message, an admin note). */
export function Quote({ children }: { children: string }) {
  return (
    <Section className="sx-rule" style={{ borderLeft: `2px solid ${brand.line}`, padding: "0 0 0 14px", margin: "0 0 18px" }}>
      <Text className="sx-ink" style={{ margin: 0, color: brand.ink, fontSize: "15px", lineHeight: "24px", whiteSpace: "pre-wrap" }}>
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
  return <Hr className="sx-rule" style={{ border: "none", borderTop: `1px solid ${brand.line}`, margin: "8px 0 18px" }} />;
}

/** A plain link on its own line, for a "see more" that isn't the email's one action (a receipt's invoice, an order's tracking page). */
export function TextLink({ href, children }: { href: string; children: string }) {
  return (
    <Text className="sx-ink" style={{ margin: "0 0 16px", color: brand.ink, fontSize: "16px", lineHeight: "26px" }}>
      <Link href={href} className="sx-link" style={{ color: brand.violet, textDecoration: "underline" }}>
        {children}
      </Link>
    </Text>
  );
}

/**
 * The one thing in an email that must stand out (a reference to keep, an amount due, a deadline),
 * in a classic way: a thin accent rule on a light-grey panel. At most one per email; routine facts
 * stay as plain "Label: value" lines.
 */
export function Highlight({ label, value, note }: { label: string; value: string; note?: string }) {
  return (
    <Section className="sx-hl" style={{ backgroundColor: brand.panel, borderLeft: `3px solid ${brand.violet}`, padding: "14px 18px", margin: "4px 0 20px" }}>
      <Text className="sx-muted" style={{ margin: 0, color: brand.muted, fontSize: "13px", lineHeight: "20px" }}>
        {label}
      </Text>
      <Text className="sx-ink" style={{ margin: "2px 0 0", color: brand.ink, fontSize: "20px", lineHeight: "28px", fontWeight: 700 }}>
        {value}
      </Text>
      {note ? (
        <Text className="sx-muted" style={{ margin: "2px 0 0", color: brand.muted, fontSize: "14px", lineHeight: "21px" }}>
          {note}
        </Text>
      ) : null}
    </Section>
  );
}

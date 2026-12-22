import Link from "next/link";
import { Logo } from "@/components/brand/logo";
import { TechLogo } from "@/components/tech/stack-strip";
import { findTech } from "@/modules/tech/registry";
import { getSiteSettings, getSocialProfiles } from "@/modules/settings/queries";
import { getClientPortalOpen } from "@/modules/people/client-portal";
import { getShopVisible } from "@/modules/shop/queries";
import { shopHomeHref } from "@/modules/shop/urls";
import { copyrightLine, visibleFooterColumns } from "@/modules/site/globals";
import { getSiteGlobals, getStrings } from "@/modules/site/site-queries";
import { NewsletterForm } from "./newsletter-form";

/**
 * Footer from Admin → Site. The shop link shows only while the shop is visible (switched on,
 * with a product to list), and points at the shop's home. "Client login" shows once a client
 * account exists. The email is Settings → Contact email. Social profiles come from Settings →
 * Social links (getSocialProfiles).
 */
export async function SiteFooter() {
  const [{ footer }, s, settings, shopOn, portalOpen, profiles] = await Promise.all([
    getSiteGlobals(),
    getStrings(),
    getSiteSettings(),
    getShopVisible().catch(() => false),
    getClientPortalOpen().catch(() => false),
    getSocialProfiles(),
  ]);
  const columns = visibleFooterColumns(footer, shopOn, shopHomeHref(), portalOpen);
  const email = settings.contactEmail;
  return (
    <footer className="dk overflow-hidden border-t border-deep-line">
      <div className="w flex flex-col gap-16 pt-[96px] pb-9 max-[900px]:gap-14 max-[900px]:pt-[72px] max-[900px]:pb-8 max-[640px]:pb-[92px]">
        <div className="grid grid-cols-[1.1fr_1.25fr] gap-14 max-[900px]:grid-cols-1">
          {/* `[&_form_a]`: the newsletter's "privacy notice" link stays on one line. */}
          <div className="flex flex-col items-start gap-6">
            <Link href="/" aria-label={s["nav.home_aria"]} className="text-on-deep! no-underline">
              <Logo />
            </Link>
            <a
              href={`mailto:${email}`}
              className="inline-block min-h-11 max-w-full py-2 font-display text-[clamp(26px,3.2vw,46px)] leading-[1.05] font-[740] [font-stretch:114%] [overflow-wrap:anywhere] tracking-[-0.03em] text-on-deep! no-underline hover:underline hover:decoration-lilac hover:decoration-4 hover:underline-offset-8"
            >
              {email}
            </a>
            {footer.tagline ? <p className="m-0 max-w-[44ch] text-[17px] text-on-deep2">{footer.tagline}</p> : null}
            {profiles.length ? (
              // -my-2: the links' 44px tap rows leave spare space above and below the labels, so the
              // list sits closer than the gap to keep the column's rhythm even.
              <ul aria-label="Social profiles" className="-my-2 flex list-none flex-wrap gap-x-5 gap-y-1 p-0">
                {profiles.map((p) => (
                  <li key={p.href}>
                    <a
                      href={p.href}
                      rel="me noopener"
                      target="_blank"
                      data-platform={p.platform}
                      className="inline-flex min-h-[44px] items-center gap-2 text-base font-semibold text-on-deep2! no-underline hover:text-on-deep! hover:underline hover:underline-offset-4"
                    >
                      <TechLogo tech={findTech(p.platform)} size={16} />
                      {p.label}
                      <span className="sr-only"> (opens in a new tab)</span>
                    </a>
                  </li>
                ))}
              </ul>
            ) : null}
            {footer.showNewsletter ? (
              <NewsletterForm
                labels={{
                  aria: s["form.newsletter.aria"],
                  label: s["form.newsletter.label"],
                  placeholder: s["form.newsletter.placeholder"],
                  submit: s["form.newsletter.submit"],
                  sending: s["form.common.sending"],
                  consent: s["form.newsletter.consent"],
                  privacy: s["form.newsletter.privacy_link"],
                }}
              />
            ) : null}
          </div>
          {/* Phones: two columns, the first only as wide as its links, so the longer service names
              fit on one line and the rows of both columns line up. */}
          <div className="grid grid-cols-[.8fr_1.25fr_.9fr] gap-8 max-[640px]:grid-cols-[fit-content(50%)_minmax(0,1fr)]">
            {columns.map((col, i) => (
              <div key={`${col.title}-${i}`}>
                <p className="m-0 mb-3 text-[13px] leading-[1.3] font-semibold [font-stretch:88%] text-on-deep2">{col.title}</p>
                <ul className="m-0 list-none p-0">
                  {col.links.map((l) => (
                    <li key={l.href}>
                      <Link
                        href={l.href}
                        className="flex min-h-[38px] items-center py-1.5 max-[900px]:min-h-[44px] text-base leading-[1.35] text-on-deep2! no-underline hover:text-on-deep! hover:underline hover:underline-offset-4"
                      >
                        {l.label}
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-deep-line pt-6 text-sm text-on-deep2">
          <span>{copyrightLine(footer.copyright)}</span>
          <span className="flex flex-wrap items-center gap-x-5 gap-y-2 max-[900px]:gap-y-0">
            {footer.legal.map((l) => (
              <Link
                key={l.href}
                href={l.href}
                className="text-on-deep2! no-underline hover:text-on-deep! hover:underline max-[900px]:inline-flex max-[900px]:min-h-[44px] max-[900px]:items-center"
              >
                {l.label}
              </Link>
            ))}
            {footer.handleLine ? <span>{footer.handleLine}</span> : null}
          </span>
        </div>
      </div>
    </footer>
  );
}

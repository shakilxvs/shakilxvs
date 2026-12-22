import Link from "next/link";
import { getSiteGlobals, getStrings, getThemeCss } from "@/modules/site/site-queries";
import { stalledSvg } from "@/components/tech/glyphs";
import { getSiteSettings } from "@/modules/settings/queries";

/**
 * Theme overrides from Admin → Theme, as CSS variables. Renders nothing while the theme is the
 * default, so an untouched site ships exactly the stylesheet it always did. No JS.
 */
export async function SiteTheme() {
  const css = await getThemeCss();
  return css ? <style data-site-theme dangerouslySetInnerHTML={{ __html: css }} /> : null;
}

/** Skip link (text from Admin → Strings). */
export async function SkipLink() {
  const s = await getStrings();
  return (
    <a
      href="#main"
      className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:rounded-full focus:bg-surface focus:px-4 focus:py-2"
    >
      {s["a11y.skip_to_content"]}
    </a>
  );
}

/** Optional bar above the header (Admin → Site → Announcement bar). */
export async function AnnouncementBar() {
  const [{ announcement: a }, t] = await Promise.all([getSiteGlobals(), getStrings()]);
  if (!a.enabled || !a.text.trim()) return null;
  const tone = a.tone === "deep" ? "dk bg-deep text-on-deep" : "bg-accent text-accent-ink";
  return (
    <div role="region" aria-label={t["announcement.aria"]} className={`${tone} relative z-30 text-center text-[15px] font-semibold`}>
      <p className="mx-auto m-0 max-w-[1280px] px-5 py-2.5">
        {a.text}
        {a.link.href ? (
          <>
            {" "}
            <Link href={a.link.href} className="text-current! underline underline-offset-4">
              {a.link.label || t["announcement.learn_more"]}
            </Link>
          </>
        ) : null}
      </p>
    </div>
  );
}

/** The 500 page's copy, handed to the client error boundary without an extra request. */
export async function ErrorCopy() {
  const [{ errorPages }, t, settings] = await Promise.all([getSiteGlobals(), getStrings(), getSiteSettings()]);
  // The drawing rides along as markup, so the client error page needs no drawing code. The
  // Contact button's words travel as `contactButton`: `contact` is the email line's lead-in.
  const { contact: contactButton, ...serverError } = errorPages.serverError;
  const copy = { ...serverError, contactButton, art: stalledSvg("artd"), contact: t["error.contact"], email: settings.contactEmail };
  const json = JSON.stringify(copy).replace(/</g, "\\u003c");
  return <script type="application/json" id="site-error-copy" dangerouslySetInnerHTML={{ __html: json }} />;
}

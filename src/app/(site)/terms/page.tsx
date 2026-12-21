import type { Metadata } from "next";
import Link from "next/link";
import { PageHero } from "@/components/ui/page-hero";
import { DraftTag } from "@/components/ui/placeholders";
import { getShowPlaceholders } from "@/modules/settings";
import { formatDate } from "@/lib/format";
import { pageMetadata } from "@/lib/seo/metadata";
import { SITE } from "@/lib/site";
import s from "../privacy/legal.module.css";

const UPDATED = "2026-12-22";

export const metadata: Metadata = pageMetadata({
  title: "Terms of use",
  description: "The plain terms for using the shakilxvs website. Project work is covered by its own written agreement.",
  path: "/terms",
});

/*
 * Draft written for the rebuild (no terms existed on the legacy site). Must be reviewed by a
 * lawyer before launch; governing law stays a labelled slot until the owner confirms it.
 */
export default async function TermsPage() {
  const showPlaceholders = await getShowPlaceholders();
  return (
    <>
      <PageHero kicker="Legal" title="Terms of use" lead="The plain rules for using this website.">
        <p className={s.meta}>
          <span>
            Last updated <time dateTime={UPDATED}>{formatDate(UPDATED)}</time>
          </span>
          <DraftTag>Draft, needs legal review</DraftTag>
        </p>
      </PageHero>

      <section className="bgp" aria-label="Terms of use text">
        <div className="w">
          <div className={s.prose}>
            <h2>About these terms</h2>
            <p>
              These terms cover your use of this website, run by {SITE.name}, a studio based in {SITE.location.city}, {SITE.location.country}. By using the site you
              accept them. Questions go to <a href={`mailto:${SITE.email}`}>{SITE.email}</a>.
            </p>

            <h2>Project work</h2>
            <p>
              Sending a brief does not create a contract. Any project we take on is covered by a separate written quote or agreement, and that document wins over
              anything on this site.
            </p>

            <h2>Our content</h2>
            <p>
              Text, design and code on this site belong to {SITE.name} unless stated otherwise. Screenshots and names of client projects belong to those clients and
              are shown as examples of our work. Please do not copy or reuse them without asking.
            </p>

            <h2>Using the site</h2>
            <ul>
              <li>Do not try to break, overload or get around the security of the site or its forms.</li>
              <li>Do not send spam, harmful code or content you have no right to share.</li>
              <li>The client portal is only for people we have invited.</li>
            </ul>

            <h2>Links to other sites</h2>
            <p>We link to live client sites and other pages we do not run. We are not responsible for their content or how they handle your data.</p>

            <h2>No guarantees</h2>
            <p>
              We keep the site accurate and working, but it is provided as it is. Articles and examples are general information, not advice for your specific
              situation.
            </p>

            <h2>Privacy</h2>
            <p>
              How we handle your data is set out in our <Link href="/privacy">privacy notice</Link>.
            </p>

            {showPlaceholders ? (
              <>
                <h2>Governing law</h2>
                <p>[Governing law and jurisdiction, to be confirmed by the studio]</p>
              </>
            ) : null}

            <h2>Changes</h2>
            <p>We may update these terms. The date at the top shows the latest version.</p>
          </div>
        </div>
      </section>
    </>
  );
}

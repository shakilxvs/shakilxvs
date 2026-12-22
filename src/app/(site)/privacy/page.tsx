import type { Metadata } from "next";
import Link from "next/link";
import { PageHero } from "@/components/ui/page-hero";
import { DraftTag } from "@/components/ui/placeholders";
import { formatDate } from "@/lib/format";
import { pageMetadata } from "@/lib/seo/metadata";
import { SITE } from "@/lib/site";
import s from "./legal.module.css";

const UPDATED = "2026-12-22";

export const metadata: Metadata = pageMetadata({
  title: "Privacy notice",
  description: "What shakilxvs collects when you use this site or send us a brief, why, and who helps us run it.",
  path: "/privacy",
});

/*
 * Draft written for the rebuild (no privacy text existed on the legacy site). It describes the
 * current stack honestly and must be reviewed by a lawyer before launch.
 */
export default function PrivacyPage() {
  return (
    <>
      <PageHero
        kicker="Legal"
        title="Privacy notice"
        lead="What we collect, why, and who helps us run this site. Short and plain."
      >
        <p className={s.meta}>
          <span>
            Last updated <time dateTime={UPDATED}>{formatDate(UPDATED)}</time>
          </span>
          <DraftTag>Draft, needs legal review</DraftTag>
        </p>
      </PageHero>

      <section className="bgp" aria-label="Privacy notice text">
        <div className="w">
          <div className={s.prose}>
            <h2>Who we are</h2>
            <p>
              {SITE.name} is a product and technology studio based in {SITE.location.city}, {SITE.location.country}. For anything in this notice, write to{" "}
              <a href={`mailto:${SITE.email}`}>{SITE.email}</a>.
            </p>

            <h2>What we collect</h2>
            <ul>
              <li>
                <strong>Your project brief.</strong> When you use the <Link href="/contact">contact form</Link>, we receive your answers: project type, scope, budget,
                timeline, name, email, company and message.
              </li>
              <li>
                <strong>Other forms.</strong> If you apply for a role or use another form, we receive what you enter there.
              </li>
              <li>
                <strong>Technical data.</strong> Like every website, our host receives your IP address, browser and the pages you request, so it can serve them.
              </li>
            </ul>

            <h2>How we use it</h2>
            <p>We use your answers only to reply to you and to plan the work you asked about. We do not sell your data and we do not use it for advertising.</p>
            <p>
              Today, form submissions are checked and accepted, and we keep a log entry without personal data: the form name, a reference, the field names and the
              time. Your answers are not yet stored in a database. We will update this notice before that changes.
            </p>

            <h2>Spam protection</h2>
            <p>
              Forms are protected by Cloudflare Turnstile, which checks that a person is sending them. Cloudflare processes technical signals from your browser for
              this check. We also count recent submissions per IP address for a few minutes to stop floods; that count is kept in memory and then dropped.
            </p>

            <h2 id="assistant">The site assistant</h2>
            <p>
              The &ldquo;Ask shakilxvs&rdquo; button opens an assistant that answers from the pages of this site. It loads only when you open it. What you type is
              sent to our server to find matching pages and, when a language model is switched on, to that model with excerpts from our pages. Nothing else about
              you is sent to the model: no name, email, IP address or cookie. Please don&apos;t type passwords, payment details or anything private.
            </p>
            <p>
              We may keep the questions and answers for up to 90 days (the assistant shows the exact period) to improve answers and stop abuse, next to a code
              made from your IP address that changes every day and cannot be turned back into it. We also count requests per IP address and per chat to limit
              misuse. If you send a brief from the assistant, it is handled like the contact form above. You can ask us to delete a conversation.
            </p>

            <h2>Who helps us run the site</h2>
            <ul>
              <li>
                <strong>Vercel</strong> hosts the site and processes request data to serve pages.
              </li>
              <li>
                <strong>Cloudinary</strong> stores and serves our images. Your browser loads images from Cloudinary&apos;s servers.
              </li>
              <li>
                <strong>Cloudflare</strong> runs the Turnstile check on our forms and, when the assistant uses a language model, runs that model (Workers AI).
              </li>
            </ul>
            <p>These providers may process data outside your country, under their own privacy terms.</p>

            <h2>Cookies and storage</h2>
            <p>
              We do not use analytics or advertising cookies. Your light or dark theme choice is saved in your browser&apos;s local storage. The assistant keeps a random chat id in your browser&apos;s session storage until you close the tab. If you sign in to the client
              portal, we set a cookie that keeps you signed in.
            </p>

            <h2>Your choices</h2>
            <p>
              You can ask what we hold about you, ask us to correct it, or ask us to delete it. Write to <a href={`mailto:${SITE.email}`}>{SITE.email}</a> and we will
              answer.
            </p>

            <h2>Changes</h2>
            <p>If we change how we handle data, we update this page and the date at the top.</p>
          </div>
        </div>
      </section>
    </>
  );
}

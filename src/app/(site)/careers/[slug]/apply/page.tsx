import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { ApplicationForm } from "@/components/careers/application-form";
import { BackIcon } from "@/components/ui/icons";
import { KeepHyphens } from "@/components/ui/keep-hyphens";
import { pageMetadata } from "@/lib/seo/metadata";
import { SITE } from "@/lib/site";
import { mediaConfig } from "@/modules/media/config";
import { getJob, getRolePage } from "@/modules/recruitment";
import { submitApplication } from "@/modules/recruitment/apply-actions";
import { defaultFields } from "@/modules/recruitment/form-schema";
import { getApplyTarget } from "@/modules/recruitment/forms";
import { getStrings } from "@/modules/site/site-queries";
import { pick, t } from "@/modules/site/strings";
import s from "../job.module.css";

type Props = { params: Promise<{ slug: string }> };

// Rendered on every request, never from the page cache. This page's job is to check the role's
// status now: an open role shows the form; paused, under review, filled, closed or past its
// deadline sends the visitor to the role page. A cached copy outlives a status change. On-demand
// revalidation serves the stale copy once, and the role page prefetches this route while the role
// is still open, so an old /apply link could show the form for a paused role, or a cached 404.
export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const [job, strings] = await Promise.all([getJob(slug), getStrings()]);
  if (!job) return {};
  return pageMetadata({
    title: t(strings, "apply.meta.title", { role: job.title }),
    description: t(strings, "apply.meta.description", { role: job.title, site: SITE.name }),
    path: `/careers/${job.slug}/apply`,
    noindex: true,
  });
}

const PIPELINE = [1, 2, 3, 4, 5] as const;

/** Apply step: the role's questions (or the default ones), CV upload and consent. Every word is in Texts → Apply page. */
export default async function ApplyPage({ params }: Props) {
  const { slug } = await params;
  const [page, target, strings] = await Promise.all([getRolePage(slug), getApplyTarget(slug), getStrings()]);
  if (!page) notFound();
  // Paused, under review, filled, closed or past its deadline: the role page says so. The same
  // goes when the role has a page but no apply target (only an open role has one). The two reads
  // run in parallel, so a status change landing between them can disagree for one request. The
  // role page is the right place then, not a 404.
  if (page.notice || !target) redirect(`/careers/${page.job.slug}`);
  const { job } = page;
  const tx = (key: string, vars?: Record<string, string | number>) => t(strings, key, vars);

  return (
    <>
      <section className={s.hero} aria-labelledby="ap-h">
        <div className="w" style={{ maxWidth: 1040 }}>
          <div className={s.col} style={{ gap: 20, marginBottom: 40 }}>
            <Link href={`/careers/${job.slug}`} className={s.back}>
              <BackIcon />
              {tx("apply.back")}
            </Link>
            <h1 id="ap-h" className="h2">
              {tx("apply.title")}
            </h1>
            <p className="lead" style={{ margin: 0 }}>
              <KeepHyphens text={job.title} />
            </p>
          </div>
          <ApplicationForm
            action={submitApplication.bind(null, job.slug)}
            fields={target.formId ? target.fields : defaultFields(strings)}
            role={job.title}
            uploads={mediaConfig().uploads}
            labels={pick(strings, "apply.")}
          />
          <p style={{ margin: "20px 0 0", color: "var(--ink2)" }}>
            {tx("apply.trouble")} <a href={`mailto:${SITE.email}?subject=${encodeURIComponent(tx("apply.mail_subject", { role: job.title }))}`}>{SITE.email}</a>.
          </p>
        </div>
      </section>

      <section className="bgp sec" aria-labelledby="nx-h">
        <div className="w" style={{ maxWidth: 1040 }}>
          <h2 id="nx-h" className="h2" style={{ marginBottom: 48 }}>
            {tx("apply.next.title")}
          </h2>
          <ol className={s.pl}>
            {PIPELINE.map((n) => (
              <li key={n}>
                <div className="sn" aria-hidden="true">
                  {n}
                </div>
                <h3 className="h3" style={{ fontSize: 22 }}>
                  {tx(`apply.next.${n}.title`)}
                </h3>
                <p>{tx(`apply.next.${n}.text`)}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>
    </>
  );
}

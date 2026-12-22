import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { ApplicationForm } from "@/components/careers/application-form";
import { BackIcon } from "@/components/ui/icons";
import { KeepHyphens } from "@/components/ui/keep-hyphens";
import { pageMetadata } from "@/lib/seo/metadata";
import { SITE } from "@/lib/site";
import { mediaConfig } from "@/modules/media/config";
import { getJob, getRolePage, listJobSlugs } from "@/modules/recruitment";
import { submitApplication } from "@/modules/recruitment/apply-actions";
import { getApplyTarget } from "@/modules/recruitment/forms";
import { getStrings } from "@/modules/site/site-queries";
import { pick, t } from "@/modules/site/strings";
import s from "../job.module.css";

type Props = { params: Promise<{ slug: string }> };

// New slugs published from the CMS render on first request (unknown ones 404).
export const dynamicParams = true;
// The hourly pass sends visitors back to the role page once its deadline day ends.
export const revalidate = 3600;

export async function generateStaticParams() {
  return (await listJobSlugs()).map((slug) => ({ slug }));
}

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
  // Paused, under review, filled, closed or past its deadline: the role page says so.
  if (page.notice) redirect(`/careers/${page.job.slug}`);
  if (!target) notFound();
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
            fields={target.fields}
            role={job.title}
            uploads={mediaConfig().uploads}
            labels={pick(strings, "apply.")}
          />
          <p style={{ margin: "20px 0 0", color: "var(--ink2)" }}>
            {tx("apply.trouble")} <a href={`mailto:${SITE.email}?subject=${encodeURIComponent(`Application: ${job.title}`)}`}>{SITE.email}</a>.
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

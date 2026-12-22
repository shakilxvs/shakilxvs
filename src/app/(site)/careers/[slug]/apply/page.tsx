import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ApplicationForm } from "@/components/careers/application-form";
import { BackIcon } from "@/components/ui/icons";
import { pageMetadata } from "@/lib/seo/metadata";
import { SITE } from "@/lib/site";
import { mediaConfig } from "@/modules/media/config";
import { APPLICATION_PIPELINE, getJob, listJobSlugs } from "@/modules/recruitment";
import { submitApplication } from "@/modules/recruitment/apply-actions";
import { getApplyTarget } from "@/modules/recruitment/forms";
import s from "../job.module.css";

type Props = { params: Promise<{ slug: string }> };

// New slugs published from the CMS render on first request (unknown ones 404).
export const dynamicParams = true;

export async function generateStaticParams() {
  return (await listJobSlugs()).map((slug) => ({ slug }));
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const job = await getJob(slug);
  if (!job) return {};
  return pageMetadata({
    title: `Apply: ${job.title}`,
    description: `How to apply for ${job.title} at ${SITE.name}.`,
    path: `/careers/${job.slug}/apply`,
    noindex: true,
  });
}

/** Apply step: the role's questions (or the default ones), CV upload and consent. */
export default async function ApplyPage({ params }: Props) {
  const { slug } = await params;
  const [job, target] = await Promise.all([getJob(slug), getApplyTarget(slug)]);
  if (!job || !target) notFound();

  return (
    <>
      <section className={s.hero} aria-labelledby="ap-h" style={{ background: "var(--bg2)" }}>
        <div className="w" style={{ maxWidth: 1040 }}>
          <div className={s.col} style={{ gap: 20, marginBottom: 40 }}>
            <Link href={`/careers/${job.slug}`} className={s.back}>
              <BackIcon />
              The role
            </Link>
            <h1 id="ap-h" className="h2">
              Apply
            </h1>
            <p className="lead" style={{ margin: 0 }}>
              {job.title}{" "}
              {job.sample ? (
                <span className="tag" style={{ verticalAlign: "middle", marginLeft: 6 }}>
                  Sample
                </span>
              ) : null}
            </p>
          </div>
          <ApplicationForm action={submitApplication.bind(null, job.slug)} fields={target.fields} role={job.title} uploads={mediaConfig().uploads} />
          <p style={{ margin: "20px 0 0", color: "var(--ink2)" }}>
            Trouble with the form? Email <a href={`mailto:${SITE.email}?subject=${encodeURIComponent(`Application: ${job.title}`)}`}>{SITE.email}</a>.
          </p>
        </div>
      </section>

      <section className="bgp sec" aria-labelledby="nx-h">
        <div className="w">
          <h2 id="nx-h" className="h2" style={{ marginBottom: 48 }}>
            What happens next
          </h2>
          <ol className={s.pl}>
            {APPLICATION_PIPELINE.map((step, i) => (
              <li key={step.title}>
                <div className="sn" aria-hidden="true">
                  {i + 1}
                </div>
                <h3 className="h3" style={{ fontSize: 22 }}>
                  {step.title}
                </h3>
                <p>{step.text}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>
    </>
  );
}

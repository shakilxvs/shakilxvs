import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { BackIcon } from "@/components/ui/icons";
import { pageMetadata } from "@/lib/seo/metadata";
import { SITE } from "@/lib/site";
import { APPLICATION_PIPELINE, getJob, listJobSlugs } from "@/modules/recruitment";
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

/**
 * Apply step. TODO(Phase 6): replace this page with the role-specific application form
 * (stepper, CV upload, review and consent) that writes to the `applications` table.
 */
export default async function ApplyPage({ params }: Props) {
  const { slug } = await params;
  const job = await getJob(slug);
  if (!job) notFound();

  const subject = encodeURIComponent(`Application: ${job.title}`);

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
          <div className={s.pn}>
            <h2 className="h3" style={{ fontSize: 28 }}>
              The form for this role is not open yet.
            </h2>
            <p>Send a general application and name this role in your note, or email us your CV and a few lines about your work.</p>
            <div style={{ display: "flex", flexWrap: "wrap", gap: 12 }}>
              <Link href="/careers#apply" className="btn bp">
                Send a general application
              </Link>
              <a href={`mailto:${SITE.email}?subject=${subject}`} className="btn bs">
                {SITE.email}
              </a>
            </div>
          </div>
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

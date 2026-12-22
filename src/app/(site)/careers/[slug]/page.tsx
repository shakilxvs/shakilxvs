import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { JsonLd } from "@/components/seo/json-ld";
import { BackIcon } from "@/components/ui/icons";
import { KeepHyphens } from "@/components/ui/keep-hyphens";
import { Markdown } from "@/components/ui/markdown";
import { stripInline } from "@/lib/markdown";
import { getShowPlaceholders } from "@/modules/settings";
import { getSeoDefaults } from "@/modules/settings/queries";
import { breadcrumbLd, jobPostingLd } from "@/lib/seo/jsonld";
import { withEntitySeo } from "@/lib/seo/entity-seo";
import { pageMetadata } from "@/lib/seo/metadata";
import { fmtDay } from "@/lib/format";
import { departmentName, employmentLabel, getRolePage, type Job, listJobSlugs, remoteLabel } from "@/modules/recruitment";
import { NOTICE_KEYS } from "@/modules/recruitment/role-status";
import { getStrings } from "@/modules/site/site-queries";
import { t, type Strings } from "@/modules/site/strings";
import s from "./job.module.css";

type Props = { params: Promise<{ slug: string }> };

// New slugs published from the CMS render on first request (unknown ones 404).
export const dynamicParams = true;
// Saves refresh the page at once; the hourly pass closes a role when its deadline day ends.
export const revalidate = 3600;

export async function generateStaticParams() {
  return (await listJobSlugs()).map((slug) => ({ slug }));
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const [page, strings] = await Promise.all([getRolePage(slug), getStrings()]);
  if (!page) return {};
  const { job, notice } = page;
  return pageMetadata(
    withEntitySeo(job.seo, {
      title: job.title,
      description: t(strings, "careers.role.meta_description", {
        title: job.title,
        remote: remoteLabel(job.remote, strings).toLowerCase(),
        type: employmentLabel(job.employmentType, strings).toLowerCase(),
        summary: job.summary,
      }),
      path: `/careers/${job.slug}`,
      // Sample roles stay out of search until real hiring opens; closed roles leave it.
      noindex: job.sample || Boolean(notice),
      // The role's own share card (opengraph-image.tsx), not the site card.
      fileImage: true,
    }),
  );
}

/** Plain-text description for JobPosting structured data. */
function postingText(job: Job, strings: Strings) {
  const list = (title: string, items: string[]) => (items.length ? `${title}: ${items.join(" ")}` : "");
  const about = (job.description ?? "")
    .split("\n")
    .map((line) => stripInline(line.replace(/^(#{2,3}|>|-|\d+\.)\s+/, "")))
    .join("\n")
    .trim();
  return [
    job.summary,
    about,
    list(strings["careers.role.work"], job.responsibilities),
    list(strings["careers.role.provide"], job.offer ?? []),
    list(strings["careers.role.bring"], job.requirements),
    list(strings["careers.role.nice"], job.niceToHave),
  ]
    .filter(Boolean)
    .join("\n\n");
}

export default async function JobPage({ params }: Props) {
  const { slug } = await params;
  const [showPlaceholders, page, strings, { org }] = await Promise.all([getShowPlaceholders(), getRolePage(slug), getStrings(), getSeoDefaults()]);
  if (!page) notFound();
  const { job, notice } = page;
  const noticeText = notice ? t(strings, NOTICE_KEYS[notice.status], { date: fmtDay(notice.date) }) : null;

  const path = `/careers/${job.slug}`;
  const sections = [
    { title: strings["careers.role.work"], items: job.responsibilities },
    { title: strings["careers.role.provide"], items: job.offer ?? [] },
    { title: strings["careers.role.bring"], items: job.requirements },
    { title: strings["careers.role.nice"], items: job.niceToHave },
  ].filter((x) => x.items.length);
  const pay = job.pay ?? (showPlaceholders ? "[Pay band]" : null);

  return (
    <>
      {/* Only real, open roles get JobPosting data; samples must never reach Google Jobs. */}
      {!job.sample && !notice ? (
        <JsonLd
          data={[
            jobPostingLd({
              title: job.title,
              path,
              description: postingText(job, strings),
              datePosted: job.postedAt,
              validThrough: job.validThrough,
              employmentType: job.employmentType,
              remote: job.remote === "remote",
              location: job.location,
              orgName: org.name,
            }),
            breadcrumbLd([
              { name: strings["careers.role.crumb.home"], path: "/" },
              { name: strings["careers.role.crumb.careers"], path: "/careers" },
              { name: job.title, path },
            ]),
          ]}
        />
      ) : null}

      <section className={`bgp ${s.hero}`} aria-labelledby="hero-h">
        <div className={`w ${s.col}`}>
          <Link href="/careers" className={s.back}>
            <BackIcon />
            {strings["careers.role.back"]}
          </Link>
          <div className="tags">
            <span className="tag">{departmentName(job.department, strings)}</span>
          </div>
          <h1 id="hero-h" className="h1" style={{ maxWidth: "14ch" }}>
            <span className="lnw">
              <span className="ln">
                <KeepHyphens text={job.title} />
              </span>
            </span>
          </h1>
          <dl className={s.fx}>
            <div className={s.kp}>
              <dt>{strings["careers.role.location"]}</dt>
              <dd>
                {job.remote === "remote"
                  ? remoteLabel("remote", strings)
                  : t(strings, "careers.role.location_value", { location: job.location, remote: remoteLabel(job.remote, strings).toLowerCase() })}
              </dd>
            </div>
            <div className={s.kp}>
              <dt>{strings["careers.role.type"]}</dt>
              <dd>{employmentLabel(job.employmentType, strings)}</dd>
            </div>
            <div className={s.kp}>
              <dt>{strings["careers.role.team"]}</dt>
              <dd>{departmentName(job.department, strings)}</dd>
            </div>
            {pay ? (
              <div className={s.kp}>
                <dt>{strings["careers.role.pay"]}</dt>
                <dd>{pay}</dd>
              </div>
            ) : null}
          </dl>
          {noticeText ? (
            <div className={s.notice}>
              <p>{noticeText}</p>
              <div className={s.acts}>
                <Link href="/careers" className="btn bp">
                  {t(strings, "apply.notice.open_roles")}
                </Link>
                <Link href="/careers#apply" className={s.quiet}>
                  {strings["careers.role.general"]}
                </Link>
              </div>
            </div>
          ) : (
            <div className={s.acts}>
              <Link href={`${path}/apply`} className="btn bp">
                {strings["careers.role.apply"]}
              </Link>
              {job.validThrough ? <p className={s.due}>{t(strings, "careers.role.apply_by", { date: fmtDay(job.validThrough) })}</p> : null}
            </div>
          )}
        </div>
      </section>

      <section className="sec" aria-labelledby="ro-h" style={{ background: "var(--bg2)" }}>
        <div className={`w ${s.rd}`}>
          <div className={s.rb}>
            <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
              <h2 id="ro-h" className="h2">
                {strings["careers.role.the_role"]}
              </h2>
              <p className="lead" style={{ margin: 0 }}>
                {job.summary}
              </p>
              {job.description ? (
                <div className={s.prose}>
                  <Markdown text={job.description} />
                </div>
              ) : null}
            </div>
            {sections.map((sec) => (
              <div key={sec.title}>
                <h3 className="h3" style={{ fontSize: 26 }}>
                  {sec.title}
                </h3>
                <ul className={s.bul}>
                  {sec.items.map((it) => (
                    <li key={it}>{it}</li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
          <aside className={s.ac} aria-labelledby="ap-h">
            <h3 id="ap-h" className="h3" style={{ fontSize: 26 }}>
              {strings["careers.role.how_we_hire"]}
            </h3>
            <ol className={s.steps}>
              {job.process.map((step) => (
                <li key={step.title}>
                  <span>
                    <strong>{step.title}.</strong> {step.text}
                  </span>
                </li>
              ))}
            </ol>
            {noticeText ? (
              <>
                <p>{noticeText}</p>
                <Link href="/careers" className="btn bp">
                  {t(strings, "apply.notice.open_roles")}
                </Link>
              </>
            ) : (
              <Link href={`${path}/apply`} className="btn bp">
                {strings["careers.role.apply_now"]}
              </Link>
            )}
            <Link href="/careers#apply" className={s.quiet}>
              {noticeText ? strings["careers.role.general"] : strings["careers.role.general_other"]}
            </Link>
          </aside>
        </div>
      </section>
    </>
  );
}

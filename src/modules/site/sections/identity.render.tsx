import Link from "next/link";
import s from "@/app/(site)/identity/identity.module.css";
import { JsonLd } from "@/components/seo/json-ld";
import { PageHero } from "@/components/ui/page-hero";
import { breadcrumbLd, offeredServices, organizationLd, personLd } from "@/lib/seo/jsonld";
import { siteUrl } from "@/lib/site-url";
import { getFounder } from "@/modules/people";
import { listPractices } from "@/modules/services";
import { getSiteSettings, getSocialProfiles } from "@/modules/settings";
import { getSiteGlobals } from "../site-queries";
import type { IdentityFactsProps } from "./identity.defs";
import type { SectionComponent } from "./types";

/**
 * The studio's facts as a definition list, plus the same facts as Organization and Person
 * JSON-LD, so what people read and what machines read can never disagree.
 */
const Facts: SectionComponent<IdentityFactsProps> = async ({ props: p, ctx }) => {
  const [founder, practices, settings, profiles, globals] = await Promise.all([
    getFounder(),
    listPractices(),
    getSiteSettings(),
    getSocialProfiles(),
    getSiteGlobals(),
  ]);
  const { city, country, phone } = globals.contact;
  const place = [city, country].filter(Boolean).join(", ");
  const email = settings.contactEmail;
  const website = siteUrl();
  const founderPath = `/team/${founder.handle}`;
  const sameAs = profiles.map((x) => x.href);

  const rows: { label: string; value: React.ReactNode }[] = [
    { label: p.labelName, value: p.name },
    ...(p.handle ? [{ label: p.labelHandle, value: p.handle }] : []),
    ...(p.summary ? [{ label: p.labelSummary, value: p.summary }] : []),
    {
      label: p.labelFounder,
      value: (
        <>
          <Link href={founderPath}>{founder.name}</Link>
          {founder.role ? `, ${founder.role}` : null}
        </>
      ),
    },
    ...(place ? [{ label: p.labelLocation, value: p.timezone ? `${place} (${p.timezone})` : place }] : []),
    ...(practices.length
      ? [
          {
            label: p.labelServices,
            value: (
              <ul className={s.inline}>
                {practices.map((x) => (
                  <li key={x.slug}>
                    <Link href={`/services/${x.slug}`}>{x.name}</Link>
                  </li>
                ))}
              </ul>
            ),
          },
        ]
      : []),
    ...(email ? [{ label: p.labelEmail, value: <a href={`mailto:${email}`}>{email}</a> }] : []),
    ...(phone ? [{ label: p.labelPhone, value: <a href={`tel:${phone.replace(/[^\d+]/g, "")}`}>{phone}</a> }] : []),
    { label: p.labelStart, value: <Link href="/contact">{`${website.replace(/^https?:\/\//, "")}/contact`}</Link> },
    { label: p.labelWebsite, value: <a href={website}>{website.replace(/^https?:\/\//, "")}</a> },
    ...(profiles.length
      ? [
          {
            label: p.labelProfiles,
            value: (
              <ul className={s.inline}>
                {profiles.map((x) => (
                  <li key={x.href}>
                    <a href={x.href} rel="me noopener" target="_blank">
                      {x.label}
                    </a>
                  </li>
                ))}
              </ul>
            ),
          },
        ]
      : []),
    ...p.extra.filter((x) => x.label && x.value).map((x) => ({ label: x.label, value: x.value })),
  ];

  return (
    <>
      <JsonLd
        data={[
          organizationLd(sameAs, offeredServices(practices), {
            name: p.name,
            handle: p.handle,
            description: p.summary,
            email,
            telephone: phone,
            city,
            country,
          }),
          ...(founder.sample ? [] : [personLd({ name: founder.name, path: founderPath, jobTitle: founder.role, sameAs })]),
          breadcrumbLd([
            { name: "Home", path: "/" },
            { name: "Identity", path: "/identity" },
          ]),
        ]}
      />
      <PageHero id={ctx.id("page-h")} kicker={p.kicker || undefined} title={p.title} lead={p.lead || undefined} />
      <section className="bgp" aria-labelledby={ctx.id("page-h")}>
        <div className="w">
          <dl className={s.facts}>
            {rows.map((r, i) => (
              <div key={i} className={s.row}>
                <dt>{r.label}</dt>
                <dd>{r.value}</dd>
              </div>
            ))}
          </dl>
        </div>
      </section>
    </>
  );
};

export const renderers: Record<string, SectionComponent<never>> = {
  "identity.facts": Facts,
};

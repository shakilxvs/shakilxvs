import { siteUrl } from "@/lib/site-url";
import { SITE } from "@/lib/site";

type Json = Record<string, unknown>;
const abs = (path: string) => (path.startsWith("http") ? path : `${siteUrl()}${path}`);

export const ORG_ID = () => `${siteUrl()}/#organization`;
export const FOUNDER_ID = () => `${siteUrl()}/#founder`;

/** `sameAs`: the profile links, from getSocialProfiles() (Settings); default: SITE.socials. */
export function organizationLd(sameAs: readonly string[] = SITE.socials.map((s) => s.href)): Json {
  return {
    "@context": "https://schema.org",
    "@type": "Organization",
    "@id": ORG_ID(),
    name: SITE.name,
    url: siteUrl(),
    logo: abs("/icons/icon-512.png"),
    email: SITE.email,
    description: SITE.description,
    address: { "@type": "PostalAddress", addressLocality: SITE.location.city, addressCountry: SITE.location.countryCode },
    founder: { "@id": FOUNDER_ID() },
    sameAs: [...sameAs],
  };
}

export function websiteLd(): Json {
  return {
    "@context": "https://schema.org",
    "@type": "WebSite",
    name: SITE.name,
    url: siteUrl(),
    publisher: { "@id": ORG_ID() },
  };
}

export function personLd(p: { name: string; path: string; jobTitle: string; image?: string; description?: string; sameAs?: readonly string[] }): Json {
  return {
    "@context": "https://schema.org",
    "@type": "Person",
    "@id": p.path === `/team/${SITE.founder.handle}` ? FOUNDER_ID() : abs(`${p.path}#person`),
    name: p.name,
    url: abs(p.path),
    jobTitle: p.jobTitle,
    worksFor: { "@id": ORG_ID() },
    ...(p.image ? { image: p.image } : {}),
    ...(p.description ? { description: p.description } : {}),
    ...(p.sameAs?.length ? { sameAs: [...p.sameAs] } : {}),
  };
}

export function serviceLd(s: { name: string; path: string; description: string; serviceType?: readonly string[] }): Json {
  return {
    "@context": "https://schema.org",
    "@type": "Service",
    name: s.name,
    url: abs(s.path),
    description: s.description,
    provider: { "@id": ORG_ID() },
    areaServed: "Worldwide",
    ...(s.serviceType?.length ? { serviceType: [...s.serviceType] } : {}),
  };
}

export function articleLd(a: { title: string; path: string; description: string; published: string; modified?: string; image?: string; section?: string }): Json {
  return {
    "@context": "https://schema.org",
    "@type": "Article",
    headline: a.title,
    description: a.description,
    url: abs(a.path),
    mainEntityOfPage: abs(a.path),
    datePublished: a.published,
    dateModified: a.modified ?? a.published,
    ...(a.image ? { image: [a.image] } : {}),
    ...(a.section ? { articleSection: a.section } : {}),
    author: { "@id": FOUNDER_ID(), "@type": "Person", name: SITE.founder.name },
    publisher: { "@id": ORG_ID() },
  };
}

export function jobPostingLd(j: {
  title: string;
  path: string;
  description: string;
  datePosted: string;
  validThrough?: string;
  employmentType: string;
  remote: boolean;
  location?: string;
}): Json {
  return {
    "@context": "https://schema.org",
    "@type": "JobPosting",
    title: j.title,
    description: j.description,
    url: abs(j.path),
    datePosted: j.datePosted,
    ...(j.validThrough ? { validThrough: j.validThrough } : {}),
    employmentType: j.employmentType,
    hiringOrganization: { "@type": "Organization", name: SITE.name, sameAs: siteUrl(), logo: abs("/icons/icon-512.png") },
    ...(j.remote
      ? { jobLocationType: "TELECOMMUTE", applicantLocationRequirements: { "@type": "Country", name: "Worldwide" } }
      : {
          jobLocation: {
            "@type": "Place",
            address: { "@type": "PostalAddress", addressLocality: j.location ?? SITE.location.city, addressCountry: SITE.location.countryCode },
          },
        }),
  };
}

export function breadcrumbLd(items: { name: string; path: string }[]): Json {
  return {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: items.map((it, i) => ({ "@type": "ListItem", position: i + 1, name: it.name, item: abs(it.path) })),
  };
}

/** Serialises JSON-LD safely for a <script> data block (no `</script>` breakout). */
export function serializeLd(data: Json | Json[]) {
  return JSON.stringify(data).replace(/</g, "\\u003c");
}

import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { JsonLd } from "@/components/seo/json-ld";
import { breadcrumbLd } from "@/lib/seo/jsonld";
import { pageMetadata } from "@/lib/seo/metadata";
import { localizeRoute } from "@/modules/inquiries/route-copy";
import { SHORT_ROUTES, contactHref } from "@/modules/inquiries/routes";
import { CmsPage } from "@/modules/site/cms-page";
import { renderers } from "@/modules/site/sections/contact.render";
import { getStrings } from "@/modules/site/site-queries";

type Params = { params: Promise<{ route: string }> };

/** One static page per short route; anything else 404s. The project brief lives on /contact. */
export const dynamicParams = false;

export function generateStaticParams() {
  return SHORT_ROUTES.map((r) => ({ route: r.slug }));
}

const find = (slug: string) => SHORT_ROUTES.find((r) => r.slug === slug);

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const base = find((await params).route);
  if (!base) return {};
  const r = localizeRoute(base, await getStrings());
  return pageMetadata({ title: r.label, description: r.description, path: contactHref(r.slug) });
}

/**
 * A contact route (/contact/partnership, /contact/client-support…): the contact page from the page
 * builder, with that route picked in the form.
 */
export default async function ContactRoutePage({ params }: Params) {
  const base = find((await params).route);
  if (!base) notFound();
  const s = await getStrings();
  const r = localizeRoute(base, s);
  return (
    <CmsPage
      slug="contact"
      renderers={renderers}
      before={
        <JsonLd
          data={breadcrumbLd([
            { name: s["contact.crumb.home"], path: "/" },
            { name: s["contact.crumb.contact"], path: "/contact" },
            { name: r.label, path: contactHref(r.slug) },
          ])}
        />
      }
    />
  );
}

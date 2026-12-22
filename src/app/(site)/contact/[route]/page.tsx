import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { JsonLd } from "@/components/seo/json-ld";
import { breadcrumbLd } from "@/lib/seo/jsonld";
import { pageMetadata } from "@/lib/seo/metadata";
import { SHORT_ROUTES, contactHref } from "@/modules/inquiries/routes";
import { CmsPage } from "@/modules/site/cms-page";
import { renderers } from "@/modules/site/sections/contact.render";

type Params = { params: Promise<{ route: string }> };

/** One static page per short route; anything else 404s. The project brief lives on /contact. */
export const dynamicParams = false;

export function generateStaticParams() {
  return SHORT_ROUTES.map((r) => ({ route: r.slug }));
}

const find = (slug: string) => SHORT_ROUTES.find((r) => r.slug === slug);

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const r = find((await params).route);
  if (!r) return {};
  return pageMetadata({ title: r.label, description: r.description, path: contactHref(r.slug) });
}

/**
 * A contact route (/contact/partnership, /contact/client-support…): the contact page from the page
 * builder, with that route picked in the form.
 */
export default async function ContactRoutePage({ params }: Params) {
  const r = find((await params).route);
  if (!r) notFound();
  return (
    <CmsPage
      slug="contact"
      renderers={renderers}
      before={
        <JsonLd
          data={breadcrumbLd([
            { name: "Home", path: "/" },
            { name: "Contact", path: "/contact" },
            { name: r.label, path: contactHref(r.slug) },
          ])}
        />
      }
    />
  );
}

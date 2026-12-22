import type { MetadataRoute } from "next";
import { siteUrl } from "@/lib/site-url";
import { listPosts } from "@/modules/blog";
import { SHORT_ROUTES, contactHref } from "@/modules/inquiries/routes";
import { listLogPosts } from "@/modules/log";
import { listPersonHandles } from "@/modules/people";
import { listProjects } from "@/modules/projects";
import { listJobs } from "@/modules/recruitment";
import { listPractices } from "@/modules/services";
import { getShopVisible, listShopDrops, listShopProducts } from "@/modules/shop/queries";
import { shopUrl } from "@/modules/shop/urls";
import { listLiveCustomPages } from "@/modules/site/queries";

/** False when the entity's own SEO fields ask search engines to skip it. */
const indexable = (e: { seo?: { noindex: boolean } | null }) => !e.seo?.noindex;

const STATIC: { path: string; priority: number; changeFrequency: MetadataRoute.Sitemap[number]["changeFrequency"] }[] = [
  { path: "/", priority: 1, changeFrequency: "weekly" },
  { path: "/services", priority: 0.9, changeFrequency: "monthly" },
  { path: "/work", priority: 0.9, changeFrequency: "weekly" },
  { path: "/about", priority: 0.7, changeFrequency: "monthly" },
  { path: "/identity", priority: 0.6, changeFrequency: "monthly" },
  { path: "/team", priority: 0.6, changeFrequency: "monthly" },
  { path: "/careers", priority: 0.6, changeFrequency: "weekly" },
  { path: "/insights", priority: 0.8, changeFrequency: "weekly" },
  { path: "/log", priority: 0.5, changeFrequency: "weekly" },
  { path: "/contact", priority: 0.8, changeFrequency: "yearly" },
  { path: "/privacy", priority: 0.2, changeFrequency: "yearly" },
  { path: "/terms", priority: 0.2, changeFrequency: "yearly" },
];

/** Every indexable public URL. Samples, placeholders and entities set to noindex are left out. */
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const base = siteUrl();
  const [practices, projects, posts, log, handles, jobs, shopOn, products, drops, custom] = await Promise.all([
    listPractices(),
    listProjects(),
    listPosts(),
    listLogPosts({ includeSamples: false }),
    listPersonHandles({ includeSamples: false }),
    listJobs(),
    getShopVisible({ includeSamples: false }),
    listShopProducts(),
    listShopDrops(),
    listLiveCustomPages(),
  ]);
  // The shop is listed only while it is visible with a real product; samples never are.
  const shop = shopOn
    ? [
        { url: shopUrl("/"), priority: 0.6 },
        ...drops.filter((d) => !d.sample).map((d) => ({ url: shopUrl(`/drops/${d.slug}`), priority: 0.5 })),
        ...products.filter((p) => !p.sample && !p.seo?.noindex).map((p) => ({ url: shopUrl(`/${p.slug}`), priority: 0.5 })),
      ]
    : [];
  return [
    ...STATIC.map((s) => ({ url: `${base}${s.path}`, priority: s.priority, changeFrequency: s.changeFrequency })),
    ...SHORT_ROUTES.map((r) => ({ url: `${base}${contactHref(r.slug)}`, priority: 0.5, changeFrequency: "yearly" as const })),
    ...practices.filter(indexable).map((p) => ({ url: `${base}/services/${p.slug}`, priority: 0.8 })),
    ...projects.filter(indexable).map((p) => ({ url: `${base}/work/${p.slug}`, priority: 0.7 })),
    ...posts.filter(indexable).map((p) => ({ url: `${base}/insights/${p.slug}`, lastModified: p.updatedAt ?? p.publishedAt, priority: 0.7 })),
    ...log.map((p) => ({ url: `${base}/log/${p.id}`, lastModified: p.postedAt, priority: 0.3 })),
    ...handles.map((h) => ({ url: `${base}/team/${h}`, priority: 0.5 })),
    ...jobs.filter((j) => !j.sample && indexable(j)).map((j) => ({ url: `${base}/careers/${j.slug}`, lastModified: j.postedAt, priority: 0.6 })),
    ...custom.filter((p) => !p.noindex).map((p) => ({ url: `${base}/${p.slug}`, lastModified: p.publishedAt ?? undefined, priority: 0.5 })),
    ...shop,
  ];
}

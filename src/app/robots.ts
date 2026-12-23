import type { MetadataRoute } from "next";
import { siteUrl } from "@/lib/site-url";

/** Private areas stay out of search; preview deployments are not indexed at all. */
export default function robots(): MetadataRoute.Robots {
  const preview = !!process.env.VERCEL_ENV && process.env.VERCEL_ENV !== "production";
  if (preview) return { rules: [{ userAgent: "*", disallow: "/" }] };
  return {
    rules: [
      {
        userAgent: "*",
        allow: "/",
        disallow: ["/admin", "/preview/", "/hub", "/portal", "/account", "/api/", "/sign-in", "/two-factor", "/testimonial/", "/review/"],
      },
    ],
    sitemap: `${siteUrl()}/sitemap.xml`,
    host: siteUrl(),
  };
}

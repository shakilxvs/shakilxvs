import type { NextConfig } from "next";
import { LEGACY_REDIRECTS, REMOVED_FEATURE_REDIRECTS, RENAMED_SLUG_REDIRECTS } from "./src/lib/legacy-redirects";
import { EDITOR_PREVIEW_PREFIX, FRAME_DENY, FRAME_SAMEORIGIN, NONCE_PREFIXES, SECURITY_HEADERS, buildCsp } from "./src/lib/security/csp";

const dev = process.env.NODE_ENV === "development";
// Preview and development deployments are never indexed (robots.ts also disallows them).
const indexable = process.env.VERCEL_ENV === "production";

// Every path except the nonce-protected areas, whose CSP the proxy sets per request.
const publicPaths = `/:path((?!${NONCE_PREFIXES.map((p) => p.slice(1)).join("|")}).*)`;
// Every path except the editor's preview, which the admin frames (same origin only).
const unframedPaths = `/:path((?!${EDITOR_PREVIEW_PREFIX.slice(1)}(?:/|$)).*)`;

const nextConfig: NextConfig = {
  poweredByHeader: false,
  reactStrictMode: true,
  serverExternalPackages: ["@electric-sql/pglite"],
  // Section renderers share CSS modules across routes; the default merge put every section's CSS
  // on every page. "graph" weighs bytes against requests per route instead.
  experimental: { cssChunking: "graph" },
  // Cloudinary resizes and re-encodes images (f_auto, q_auto); no Vercel optimiser quota.
  images: {
    loader: "custom",
    loaderFile: "./src/lib/cloudinary-loader.ts",
    deviceSizes: [390, 640, 828, 960, 1080, 1280, 1600, 2048],
    imageSizes: [64, 128, 256, 384],
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
  // 301s from the legacy site's URLs, removed features and renamed slugs (src/lib/legacy-redirects.ts),
  // and from the admin CMS screens the site editor replaced.
  async redirects() {
    return [
      ...LEGACY_REDIRECTS,
      ...REMOVED_FEATURE_REDIRECTS,
      ...RENAMED_SLUG_REDIRECTS,
      { source: "/admin/site", destination: "/admin/editor?panel=site", statusCode: 301 },
      { source: "/admin/strings", destination: "/admin/editor?panel=texts", statusCode: 301 },
      { source: "/admin/theme", destination: "/admin/editor?panel=theme", statusCode: 301 },
      { source: "/admin/pages/:id([0-9a-fA-F-]{36})", destination: "/admin/editor?pageId=:id", statusCode: 301 },
    ];
  },
  async headers() {
    return [
      { source: "/:path*", headers: SECURITY_HEADERS },
      { source: unframedPaths, headers: [FRAME_DENY] },
      // The editor's preview: framed by the admin only, never indexed (it is admin-only too).
      { source: `${EDITOR_PREVIEW_PREFIX}/:path*`, headers: [FRAME_SAMEORIGIN, { key: "X-Robots-Tag", value: "noindex, nofollow" }] },
      ...(indexable || !process.env.VERCEL_ENV ? [] : [{ source: "/:path*", headers: [{ key: "X-Robots-Tag", value: "noindex, nofollow" }] }]),
      // Private payment-methods page: shared by link only, never indexed or archived.
      { source: "/payment", headers: [{ key: "X-Robots-Tag", value: "noindex, nofollow, noarchive" }] },
      // Theme font files are content-hashed, like next/font's own.
      { source: "/fonts/theme/:file*", headers: [{ key: "Cache-Control", value: "public, max-age=31536000, immutable" }] },
      // Technology logos (public/tech): the file name carries a hash of the drawing.
      { source: "/tech/:file*", headers: [{ key: "Cache-Control", value: "public, max-age=31536000, immutable" }] },
      {
        source: publicPaths,
        headers: [
          {
            key: "Content-Security-Policy",
            value: buildCsp({ dev, preview: process.env.VERCEL_ENV === "preview", upgrade: process.env.VERCEL === "1" }),
          },
        ],
      },
    ];
  },
};

export default nextConfig;

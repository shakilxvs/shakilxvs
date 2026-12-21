import type { NextConfig } from "next";
import { NONCE_PREFIXES, SECURITY_HEADERS, buildCsp } from "./src/lib/security/csp";

const dev = process.env.NODE_ENV === "development";

// Every path except the nonce-protected areas, whose CSP the proxy sets per request.
const publicPaths = `/:path((?!${NONCE_PREFIXES.map((p) => p.slice(1)).join("|")}).*)`;

const nextConfig: NextConfig = {
  poweredByHeader: false,
  reactStrictMode: true,
  serverExternalPackages: ["@electric-sql/pglite"],
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
  async headers() {
    return [
      { source: "/:path*", headers: SECURITY_HEADERS },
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

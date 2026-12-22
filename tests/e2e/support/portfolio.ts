/** The local stand-in for Cloudflare: the real portfolio Worker on `<name>.localhost:<port>`. */
export const PROXY_PORT = Number(process.env.E2E_PROXY_PORT ?? Number(process.env.E2E_PORT ?? 3100) + 1);

/** A portfolio's subdomain address in the e2e run (Chromium resolves *.localhost to this machine). */
export const subdomain = (name: string, path = "/") => `http://${name}.localhost:${PROXY_PORT}${path}`;

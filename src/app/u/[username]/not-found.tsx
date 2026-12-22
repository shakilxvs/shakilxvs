import { PRODUCTION_ORIGIN, siteUrl } from "@/lib/site-url";
import { subdomainsLive } from "@/modules/portfolio/urls";
import s from "./not-found.module.css";

/**
 * Unknown, unpublished or turned-off portfolios. The same card as the Cloudflare Worker's 404 for
 * subdomains (workers/portfolio-proxy/worker.ts), so a visitor sees one page whichever way they came.
 */
export default function PortfolioNotFound() {
  const origin = subdomainsLive() ? PRODUCTION_ORIGIN : siteUrl();
  return (
    <div className={s.page}>
      <main className={s.col} id="main">
        <div className={s.card}>
          <span className={s.dot} aria-hidden="true" />
          <h1>Nothing here yet</h1>
        </div>
        <p className={s.text}>This address isn&rsquo;t anyone&rsquo;s page right now.</p>
        <p className={s.actions}>
          <a className={s.primary} href={origin}>
            Go to shakilxvs.com
          </a>
          <a className={s.secondary} href={`${origin}/team`}>
            Meet the team
          </a>
        </p>
      </main>
    </div>
  );
}

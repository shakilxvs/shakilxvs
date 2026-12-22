import { siteUrl } from "@/lib/site-url";
import s from "../shop.module.css";

/** What every /shop page shows while the admin switch is off. No product, price or link leaks. */
export function OpeningSoon() {
  return (
    <section className={`w ${s.soon}`} aria-labelledby="soon-h">
      <h1 id="soon-h" className="h2">
        Opening soon.
      </h1>
      <p className="lead">The shakilxvs shop isn&apos;t open yet. Check back later.</p>
      <a href={siteUrl()} className="btn bs">
        Go to shakilxvs.com
      </a>
    </section>
  );
}

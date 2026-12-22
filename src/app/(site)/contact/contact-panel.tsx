"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect } from "react";
import { contactHref, contactRoute, routeFromPath, type ContactRoute } from "@/modules/inquiries/routes";
import { BriefForm } from "./brief-form";
import type { BriefLabels } from "./brief-labels";
import { ContactForm } from "./contact-form";
import r from "./routes.module.css";

/** Set by a picker click so the next form's heading takes focus once the new route renders. */
let focusPending = false;

/**
 * The contact routes: a picker (plain links, so each route has its own URL and works without
 * JavaScript), then the project brief or the short form for the chosen route. `/contact` is the
 * project brief; `/contact/<route>` the others; `/contact?type=<route>` is sent to its URL.
 */
export function ContactPanel({
  replyWindow,
  showPlaceholders,
  labels,
  routes,
}: {
  replyWindow: string;
  showPlaceholders: boolean;
  labels: BriefLabels;
  /** Every route, in its edited wording (Admin → Texts → Contact routes). */
  routes: readonly ContactRoute[];
}) {
  const pathname = usePathname();
  const router = useRouter();
  const base = routeFromPath(pathname);
  const route = routes.find((x) => x.slug === base.slug) ?? base;

  // Deep link: /contact?type=partnership (or a type value like client_support).
  useEffect(() => {
    if (pathname !== "/contact") return;
    const target = contactRoute(new URLSearchParams(window.location.search).get("type"));
    if (target && target.slug !== "project") router.replace(contactHref(target.slug), { scroll: false });
  }, [pathname, router]);

  useEffect(() => {
    if (!focusPending) return;
    focusPending = false;
    document.getElementById(route.slug === "project" ? "brief-h" : "contact-h")?.focus();
  }, [route.slug]);

  return (
    <div className={r.panel}>
      <nav aria-labelledby="ct-route-h" className={r.picker}>
        <h2 id="ct-route-h" className={r.pickerTitle}>
          {labels["contact.picker_title"]}
        </h2>
        <ul className={r.list}>
          {routes.map((x) => (
            <li key={x.slug}>
              <Link
                href={contactHref(x.slug)}
                scroll={false}
                className={r.link}
                aria-current={x.slug === route.slug ? "page" : undefined}
                onClick={() => {
                  if (x.slug !== route.slug) focusPending = true;
                }}
              >
                {x.label}
              </Link>
            </li>
          ))}
        </ul>
      </nav>
      {route.slug === "project" ? (
        <BriefForm replyWindow={replyWindow} showPlaceholders={showPlaceholders} labels={labels} />
      ) : (
        <ContactForm key={route.slug} route={route} replyWindow={replyWindow} showPlaceholders={showPlaceholders} labels={labels} />
      )}
    </div>
  );
}

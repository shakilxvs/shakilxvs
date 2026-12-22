"use client";

import Script from "next/script";

const SITE_KEY = process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY;

/**
 * Cloudflare Turnstile widget. Renders nothing when no site key is configured
 * (dev and preview skip the check server-side). Place it inside the <form>: the widget adds
 * a hidden `cf-turnstile-response` input that the server action verifies.
 */
export function Turnstile() {
  if (!SITE_KEY) return null;
  return (
    <>
      <Script src="https://challenges.cloudflare.com/turnstile/v0/api.js" strategy="afterInteractive" />
      <div className="cf-turnstile" data-sitekey={SITE_KEY} data-theme="auto" data-size="flexible" />
    </>
  );
}

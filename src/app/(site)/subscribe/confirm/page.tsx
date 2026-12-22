import type { Metadata } from "next";
import { EmailActionCard } from "@/components/site/email-action-card";
import { confirmSubscriptionAction } from "@/modules/email/public-actions";

/** Double opt-in landing page (link in the subscribe-confirm email). */
export const metadata: Metadata = {
  title: "Confirm your subscription",
  robots: { index: false, follow: false, nocache: true },
  referrer: "no-referrer",
};

export default async function Page({ searchParams }: PageProps<"/subscribe/confirm">) {
  const sp = await searchParams;
  const token = typeof sp.t === "string" ? sp.t.slice(0, 100) : "";
  return (
    <section className="bgp hero" aria-labelledby="sub-h">
      <div className="w" style={{ maxWidth: 820 }}>
        <h1 id="sub-h" className="h2">
          Confirm your subscription
        </h1>
        {token ? (
          <EmailActionCard
            action={confirmSubscriptionAction}
            token={token}
            label="Yes, subscribe me"
            idle="One last step: press the button to start getting occasional studio updates. A few emails a month at most, and every one has an unsubscribe link."
          />
        ) : (
          <p className="lead" style={{ marginTop: 28 }}>
            This page needs the link from your confirmation email.
          </p>
        )}
      </div>
    </section>
  );
}

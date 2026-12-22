import type { Metadata } from "next";
import { EmailActionCard } from "@/components/site/email-action-card";
import { unsubscribeAction } from "@/modules/email/public-actions";

/** Footer link in every broadcast. Private: never indexed, no referrer. */
export const metadata: Metadata = {
  title: "Unsubscribe",
  robots: { index: false, follow: false, nocache: true },
  referrer: "no-referrer",
};

export default async function Page({ searchParams }: PageProps<"/unsubscribe">) {
  const sp = await searchParams;
  const token = typeof sp.t === "string" ? sp.t.slice(0, 400) : "";
  return (
    <section className="bgp hero" aria-labelledby="unsub-h">
      <div className="w" style={{ maxWidth: 820 }}>
        <h1 id="unsub-h" className="h2">
          Unsubscribe from shakilxvs updates
        </h1>
        {token ? (
          <EmailActionCard
            action={unsubscribeAction}
            token={token}
            label="Unsubscribe me"
            idle="Press the button and we'll stop sending you updates and announcements. Emails about work you have with us (invoices, replies) still reach you."
          />
        ) : (
          <p className="lead" style={{ marginTop: 28 }}>
            This page needs the link from one of our emails. Or reply to any email from us and we&apos;ll take you off the list.
          </p>
        )}
      </div>
    </section>
  );
}

import type { Metadata } from "next";
import { EmailActionCard } from "@/components/site/email-action-card";
import { unsubscribeAction } from "@/modules/email/public-actions";
import { getStrings } from "@/modules/site/site-queries";

/** Footer link in every broadcast. Private: never indexed, no referrer. Words: Texts → Newsletter. */
export async function generateMetadata(): Promise<Metadata> {
  return {
    title: (await getStrings())["subscribe.unsub.meta_title"],
    robots: { index: false, follow: false, nocache: true },
    referrer: "no-referrer",
  };
}

export default async function Page({ searchParams }: PageProps<"/unsubscribe">) {
  const [sp, t] = await Promise.all([searchParams, getStrings()]);
  const token = typeof sp.t === "string" ? sp.t.slice(0, 400) : "";
  return (
    <section className="bgp hero" aria-labelledby="unsub-h">
      <div className="w" style={{ maxWidth: 820 }}>
        <h1 id="unsub-h" className="h2">
          {t["subscribe.unsub.title"]}
        </h1>
        {token ? (
          <EmailActionCard
            action={unsubscribeAction}
            token={token}
            label={t["subscribe.unsub.button"]}
            idle={t["subscribe.unsub.idle"]}
            pendingLabel={t["subscribe.pending"]}
          />
        ) : (
          <p className="lead" style={{ marginTop: 28 }}>
            {t["subscribe.unsub.no_token"]}
          </p>
        )}
      </div>
    </section>
  );
}

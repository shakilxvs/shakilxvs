import type { Metadata } from "next";
import { EmailActionCard } from "@/components/site/email-action-card";
import { confirmSubscriptionAction } from "@/modules/email/public-actions";
import { getStrings } from "@/modules/site/site-queries";

/** Double opt-in landing page (link in the subscribe-confirm email). Words: Texts → Newsletter. */
export async function generateMetadata(): Promise<Metadata> {
  return {
    title: (await getStrings())["subscribe.confirm.title"],
    robots: { index: false, follow: false, nocache: true },
    referrer: "no-referrer",
  };
}

export default async function Page({ searchParams }: PageProps<"/subscribe/confirm">) {
  const [sp, t] = await Promise.all([searchParams, getStrings()]);
  const token = typeof sp.t === "string" ? sp.t.slice(0, 100) : "";
  return (
    <section className="bgp hero" aria-labelledby="sub-h">
      <div className="w" style={{ maxWidth: 820 }}>
        <h1 id="sub-h" className="h2">
          {t["subscribe.confirm.title"]}
        </h1>
        {token ? (
          <EmailActionCard
            action={confirmSubscriptionAction}
            token={token}
            label={t["subscribe.confirm.button"]}
            idle={t["subscribe.confirm.idle"]}
            pendingLabel={t["subscribe.pending"]}
          />
        ) : (
          <p className="lead" style={{ marginTop: 28 }}>
            {t["subscribe.confirm.no_token"]}
          </p>
        )}
      </div>
    </section>
  );
}

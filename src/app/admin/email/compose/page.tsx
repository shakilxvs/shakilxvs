import type { Metadata } from "next";
import { requireAdmin } from "@/modules/admin/context";
import { RECIPIENT_KINDS, RECIPIENT_LABELS, recipientOptions } from "@/modules/email/audiences";
import { replyToAddress } from "@/modules/email";
import { ComposeForm, type ComposeOptions } from "../forms";

export const metadata: Metadata = { title: "Compose" };

export default async function Page() {
  const { db } = await requireAdmin("/admin/email/compose");
  const lists = await Promise.all(RECIPIENT_KINDS.map((k) => recipientOptions(db, k)));
  const options: ComposeOptions = Object.fromEntries(RECIPIENT_KINDS.map((k, i) => [k, { label: RECIPIENT_LABELS[k], options: lists[i]! }]));
  return (
    <div className="e-lg2">
      <section className="a-card" aria-labelledby="compose-h">
        <div className="a-card-h">
          <h2 id="compose-h">New email</h2>
        </div>
        <div className="a-card-b">
          <ComposeForm options={options} replyTo={replyToAddress()} />
        </div>
      </section>
      <aside className="a-card e-side" aria-label="About compose">
        <div className="a-card-b">
          <h3 style={{ marginTop: 0 }}>One person, one email</h3>
          <p className="a-hint">
            Pick a client, an inquiry contact, an applicant or a team member. The address comes from their record on the server and never shows in the form.
          </p>
          <p className="a-hint">
            It sends right away under the daily limit, or waits in the queue when the limit is reached. Bounced, complained and manually
            suppressed addresses are skipped.
          </p>
          <p className="a-hint" style={{ marginBottom: 0 }}>
            For news to many people, use a broadcast: it only reaches people who opted in.
          </p>
        </div>
      </aside>
    </div>
  );
}

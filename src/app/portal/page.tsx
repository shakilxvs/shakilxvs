import { requireRole } from "@/lib/auth/guard";
import { getDb } from "@/lib/db";
import { fmtDay } from "@/lib/format";
import { formatMoney } from "@/modules/payments/money";
import { isOpen, STATUS_LABELS } from "@/modules/payments/status";
import { portalView } from "@/modules/portal/invites";

const card = "flex flex-col gap-4 rounded-r3 border border-line bg-surface p-8 max-[560px]:p-5";

export default async function Page() {
  // Pages check again: layouts don't re-run on every client navigation.
  const session = await requireRole("client", "/portal");
  const view = await portalView(getDb(), session.user.id);
  const names = view.clients.map((c) => c.company || c.name);

  return (
    <div className="flex flex-col gap-6">
      <section className="flex flex-col gap-2">
        <h1 className="h2">Client portal</h1>
        <p className="lead">{names.length ? `Invoices and projects for ${names.join(", ")}.` : "Your account isn't linked to a client yet. Reply to your invite email and we'll sort it out."}</p>
      </section>

      <section className={card} aria-labelledby="portal-invoices">
        <h2 id="portal-invoices" className="h3">
          Invoices
        </h2>
        {view.invoices.length ? (
          // On phones each invoice stacks (number, amount and due date, status, pay link) so the
          // pay link never hides behind a sideways scroll. The explicit roles keep the table's
          // semantics when its display changes.
          <div className="relative overflow-x-auto">
            <table role="table" className="w-full border-collapse text-left text-[15px] max-[560px]:block">
              <thead role="rowgroup" className="max-[560px]:sr-only">
                <tr role="row" className="border-b border-line text-[13px] text-ink3">
                  <th role="columnheader" className="py-2 pr-4 font-semibold">
                    Invoice
                  </th>
                  <th role="columnheader" className="py-2 pr-4 font-semibold">
                    Amount
                  </th>
                  <th role="columnheader" className="py-2 pr-4 font-semibold">
                    Due
                  </th>
                  <th role="columnheader" className="py-2 pr-4 font-semibold">
                    Status
                  </th>
                  <th role="columnheader" className="py-2 font-semibold">
                    <span className="sr-only">Pay link</span>
                  </th>
                </tr>
              </thead>
              <tbody role="rowgroup" className="max-[560px]:block">
                {view.invoices.map((i) => {
                  const due = i.totalMinor - i.paidMinor;
                  return (
                    <tr
                      key={i.id}
                      role="row"
                      className="border-b border-line last:border-0 max-[560px]:grid max-[560px]:grid-cols-2 max-[560px]:gap-x-4 max-[560px]:gap-y-1 max-[560px]:py-4"
                    >
                      <td role="cell" className="min-w-[11rem] py-3 pr-4 max-[560px]:col-span-2 max-[560px]:min-w-0 max-[560px]:p-0">
                        <span className="font-semibold whitespace-nowrap">{i.number}</span>
                        {i.title ? <span className="block text-[13px] text-ink3">{i.title}</span> : null}
                      </td>
                      <td role="cell" className="py-3 pr-4 whitespace-nowrap max-[560px]:p-0">
                        {formatMoney(i.totalMinor, i.currency)}
                        {i.paidMinor > 0 && due > 0 ? <span className="block text-[13px] text-ink3">{formatMoney(due, i.currency)} left</span> : null}
                      </td>
                      <td role="cell" className="py-3 pr-4 whitespace-nowrap max-[560px]:p-0 max-[560px]:text-right">
                        <span aria-hidden="true" className="min-[561px]:hidden">
                          Due{" "}
                        </span>
                        {fmtDay(i.dueDate)}
                      </td>
                      <td role="cell" className="py-3 pr-4 whitespace-nowrap max-[560px]:col-span-2 max-[560px]:p-0 max-[560px]:text-[13px] max-[560px]:text-ink3">
                        {STATUS_LABELS[i.status]}
                      </td>
                      <td role="cell" className="py-3 text-right whitespace-nowrap max-[560px]:col-span-2 max-[560px]:p-0 max-[560px]:pt-2 max-[560px]:text-left">
                        {i.status === "void" ? null : (
                          // Plain links to public pages: a full load gives them their own CSP (the
                          // portal's nonce policy would block their styles and embeds).
                          <a href={`/pay/${i.ref}`} className={`btn ${isOpen(i.status) ? "bp" : "bs"}`}>
                            {isOpen(i.status) ? `Pay ${i.number}` : `View ${i.number}`}
                          </a>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="text-ink2">No invoices yet.</p>
        )}
      </section>

      <section className={card} aria-labelledby="portal-projects">
        <h2 id="portal-projects" className="h3">
          Projects
        </h2>
        {view.projects.length ? (
          <ul className="flex flex-col gap-3">
            {view.projects.map((p) => (
              <li key={p.id} className="flex flex-col gap-1">
                {p.status === "published" ? (
                  <a href={`/work/${p.slug}`} className="font-semibold underline underline-offset-2">
                    {p.title}
                  </a>
                ) : (
                  <span className="font-semibold">{p.title}</span>
                )}
                {p.summary ? <span className="text-[14px] text-ink2">{p.summary}</span> : null}
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-ink2">No projects to show yet.</p>
        )}
      </section>
    </div>
  );
}

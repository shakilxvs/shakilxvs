import type { Metadata } from "next";
import { and, count, eq, isNull } from "drizzle-orm";
import { AdminShell } from "@/components/admin/shell";
import { inquiries, paymentSubmissions } from "@/lib/db/schema";
import { requireAdmin } from "@/modules/admin/context";
import { adminCountPendingProfiles } from "@/modules/people/admin";
import { adminCountNewApplications } from "@/modules/recruitment/applications-admin";
import "./admin.css";
import "./kit.css";

export const metadata: Metadata = {
  title: { default: "Owner console", template: "%s · Owner console" },
  robots: { index: false, follow: false },
};

export default async function Layout({ children }: LayoutProps<"/admin">) {
  const ctx = await requireAdmin("/admin");
  const [[row], [proofs], applicationsNew, profilesPending] = await Promise.all([
    ctx.db.select({ n: count() }).from(inquiries).where(and(eq(inquiries.status, "new"), isNull(inquiries.archivedAt))),
    ctx.db.select({ n: count() }).from(paymentSubmissions).where(eq(paymentSubmissions.status, "pending")),
    adminCountNewApplications(ctx.db),
    adminCountPendingProfiles(ctx.db),
  ]);
  return (
    <AdminShell
      email={ctx.email}
      counts={{
        "/admin/inquiries": Number(row?.n ?? 0),
        "/admin/payments": Number(proofs?.n ?? 0),
        "/admin/applications": applicationsNew,
        "/admin/people": profilesPending,
      }}
    >
      {children}
    </AdminShell>
  );
}

import type { Metadata } from "next";
import { count, eq } from "drizzle-orm";
import { AdminShell } from "@/components/admin/shell";
import { inquiries } from "@/lib/db/schema";
import { requireAdmin } from "@/modules/admin/context";
import "./admin.css";

export const metadata: Metadata = {
  title: { default: "Owner console", template: "%s · Owner console" },
  robots: { index: false, follow: false },
};

export default async function Layout({ children }: LayoutProps<"/admin">) {
  const ctx = await requireAdmin("/admin");
  const [row] = await ctx.db.select({ n: count() }).from(inquiries).where(eq(inquiries.status, "new"));
  return (
    <AdminShell email={ctx.email} counts={{ "/admin/inquiries": Number(row?.n ?? 0) }}>
      {children}
    </AdminShell>
  );
}

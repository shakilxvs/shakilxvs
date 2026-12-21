import type { Metadata } from "next";
import { AppShell } from "@/components/app/app-shell";
import { requireRole } from "@/lib/auth/guard";

export const metadata: Metadata = { title: "Owner console", robots: { index: false, follow: false } };

export default async function Layout({ children }: LayoutProps<"/admin">) {
  const session = await requireRole("admin", "/admin");
  return (
    <AppShell area="Owner console" email={session.user.email}>
      {children}
    </AppShell>
  );
}

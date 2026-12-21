import type { Metadata } from "next";
import { AppShell } from "@/components/app/app-shell";
import { requireRole } from "@/lib/auth/guard";

export const metadata: Metadata = { title: "Client portal", robots: { index: false, follow: false } };

export default async function Layout({ children }: LayoutProps<"/portal">) {
  const session = await requireRole("client", "/portal");
  return (
    <AppShell area="Client portal" email={session.user.email}>
      {children}
    </AppShell>
  );
}

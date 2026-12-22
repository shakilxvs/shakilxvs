import type { Metadata } from "next";
import { AppShell } from "@/components/app/app-shell";
import { requireRole } from "@/lib/auth/guard";
import "./hub.css";

export const metadata: Metadata = { title: "Team hub", robots: { index: false, follow: false } };

export default async function Layout({ children }: LayoutProps<"/hub">) {
  const session = await requireRole("team", "/hub");
  return (
    <AppShell area="Team hub" email={session.user.email}>
      {children}
    </AppShell>
  );
}

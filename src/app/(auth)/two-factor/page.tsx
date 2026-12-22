import type { Metadata } from "next";
import { AuthCard } from "@/components/auth/auth-card";
import { TwoFactorForm } from "@/components/auth/two-factor-form";
import { safeNext } from "@/lib/auth/roles";

export const metadata: Metadata = { title: "Two-factor check", robots: { index: false } };

export default async function TwoFactorPage({ searchParams }: PageProps<"/two-factor">) {
  const sp = await searchParams;
  const next = safeNext(typeof sp.next === "string" ? sp.next : undefined, "/admin");
  return (
    <AuthCard title="Two-factor check" lead="Enter the code from your authenticator app.">
      <TwoFactorForm next={next} />
    </AuthCard>
  );
}

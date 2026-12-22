import type { Metadata } from "next";
import { AuthCard } from "@/components/auth/auth-card";
import { ResetPasswordForm } from "@/components/auth/password-reset";

export const metadata: Metadata = { title: "New password", robots: { index: false }, referrer: "no-referrer" };

export default async function ResetPasswordPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const sp = await searchParams;
  const token = typeof sp.token === "string" && !sp.error ? sp.token : null;
  return (
    <AuthCard title="Choose a new password" lead="12 characters or more. Admins still need their authenticator code after this.">
      <ResetPasswordForm token={token} />
    </AuthCard>
  );
}

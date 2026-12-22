import type { Metadata } from "next";
import { connection } from "next/server";
import { AuthCard } from "@/components/auth/auth-card";
import { ForgotPasswordForm } from "@/components/auth/password-reset";

export const metadata: Metadata = { title: "Set a password", robots: { index: false } };

// Rendered per request: this route gets the nonce CSP (src/proxy.ts), and a prerendered page
// carries no nonce, so its scripts would be blocked and the form would never hydrate.
export default async function ForgotPasswordPage() {
  await connection();
  return (
    <AuthCard title="Set a password" lead="Forgot your password, or signing in for the first time? We'll email you a one-time link.">
      <ForgotPasswordForm />
    </AuthCard>
  );
}

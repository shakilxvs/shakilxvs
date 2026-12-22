import type { Metadata } from "next";
import { AuthCard } from "@/components/auth/auth-card";
import { ForgotPasswordForm } from "@/components/auth/password-reset";

export const metadata: Metadata = { title: "Set a password", robots: { index: false } };

export default function ForgotPasswordPage() {
  return (
    <AuthCard title="Set a password" lead="Forgot your password, or signing in for the first time? We'll email you a one-time link.">
      <ForgotPasswordForm />
    </AuthCard>
  );
}

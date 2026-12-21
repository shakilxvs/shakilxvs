import type { Metadata } from "next";
import { AuthCard } from "@/components/auth/auth-card";
import { SignInForm } from "@/components/auth/sign-in-form";
import { safeNext } from "@/lib/auth/roles";

export const metadata: Metadata = { title: "Sign in", robots: { index: false } };

export default async function SignInPage({ searchParams }: PageProps<"/sign-in">) {
  const sp = await searchParams;
  const next = safeNext(typeof sp.next === "string" ? sp.next : undefined, "/admin");
  return (
    <AuthCard title="Sign in" lead="For the shakilxvs team and clients.">
      <SignInForm next={next} expired={sp.reason === "expired"} />
    </AuthCard>
  );
}

import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { AuthCard } from "@/components/auth/auth-card";
import { NewBackupCodes } from "@/components/auth/backup-codes";
import { TwoFactorSetup } from "@/components/auth/two-factor-setup";
import { getSession } from "@/lib/auth/guard";
import { safeNext } from "@/lib/auth/roles";

export const metadata: Metadata = { title: "Two-factor setup", robots: { index: false } };

export default async function TwoFactorSetupPage({ searchParams }: PageProps<"/account/two-factor">) {
  const sp = await searchParams;
  const next = safeNext(typeof sp.next === "string" ? sp.next : undefined, "/admin");
  const session = await getSession();
  if (!session) redirect(`/sign-in?next=${encodeURIComponent("/account/two-factor")}`);

  if (session.user.twoFactorEnabled) {
    return (
      <AuthCard title="Two-factor is on" lead="Your account asks for an authenticator code at sign-in. Lost your backup codes? Make a new set here.">
        <div className="flex flex-col gap-3">
          <Link href={next} className="btn bp">
            Continue
          </Link>
          <NewBackupCodes />
        </div>
      </AuthCard>
    );
  }

  return (
    <AuthCard title="Set up two-factor" lead="Admin access needs an authenticator app code at every sign-in.">
      <TwoFactorSetup next={next} />
    </AuthCard>
  );
}

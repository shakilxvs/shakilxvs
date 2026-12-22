import Link from "next/link";
import { Logo } from "@/components/brand/logo";
import { ThemeToggle } from "@/components/site/theme-toggle";
import { SignOutButton } from "./sign-out-button";

/** Minimal chrome for the signed-in areas. The full consoles arrive in Phases 5 to 7. */
export function AppShell({ area, email, children }: { area: string; email: string; children: React.ReactNode }) {
  return (
    <div className="min-h-dvh bg-bg2">
      <header className="border-b border-line bg-bg">
        <div className="mx-auto flex max-w-[1280px] flex-wrap items-center gap-4 px-10 py-3 max-[560px]:px-4">
          <Link href="/" aria-label="shakilxvs home" className="text-ink! no-underline">
            <Logo size="sm" />
          </Link>
          <span className="tag">{area}</span>
          <div className="ml-auto flex items-center gap-3">
            <span className="text-sm text-ink3 max-[560px]:hidden">{email}</span>
            <ThemeToggle />
            <SignOutButton />
          </div>
        </div>
      </header>
      <main id="main" className="mx-auto max-w-[1280px] px-10 py-14 max-[560px]:px-4">
        {children}
      </main>
    </div>
  );
}

export function Placeholder({ title, lead }: { title: string; lead: string }) {
  return (
    <section className="flex flex-col gap-4 rounded-r3 border border-line bg-surface p-10 max-[560px]:p-6">
      <h1 className="h2">{title}</h1>
      <p className="lead">{lead}</p>
    </section>
  );
}

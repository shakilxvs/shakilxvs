import Link from "next/link";
import { Logo } from "@/components/brand/logo";

export function AuthCard({ title, lead, children }: { title: string; lead?: string; children: React.ReactNode }) {
  return (
    <main id="main" className="grid min-h-dvh place-items-center bg-bg2 px-5 py-16">
      <div className="flex w-full max-w-[440px] flex-col gap-8">
        <Link href="/" aria-label="shakilxvs home" className="inline-flex min-h-[44px] items-center self-start text-ink! no-underline">
          <Logo size="sm" />
        </Link>
        <div className="flex flex-col gap-6 rounded-r3 border border-line bg-surface p-8 max-[560px]:p-6">
          <div className="flex flex-col gap-2">
            <h1 className="h3">{title}</h1>
            {lead && <p className="m-0 text-ink2">{lead}</p>}
          </div>
          {children}
        </div>
      </div>
    </main>
  );
}

export function FormMessage({ tone, children }: { tone: "error" | "info"; children: React.ReactNode }) {
  return (
    <p role={tone === "error" ? "alert" : "status"} className={`m-0 text-[15px] ${tone === "error" ? "text-danger" : "text-ink2"}`}>
      {children}
    </p>
  );
}

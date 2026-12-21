import Link from "next/link";
import { Logo } from "@/components/brand/logo";
import { DesktopNav, MobileMenu } from "./nav-links";
import { START_PROJECT } from "./nav";
import { ThemeToggle } from "./theme-toggle";

export function SiteHeader() {
  return (
    <header className="relative z-20 bg-bg">
      <div className="mx-auto flex max-w-[1280px] items-center gap-5 px-10 py-4 max-[560px]:gap-2.5 max-[560px]:px-4 max-[560px]:py-3">
        <Link href="/" aria-label="shakilxvs home" className="flex min-h-11 flex-none items-center text-ink! no-underline">
          <Logo />
        </Link>
        <DesktopNav />
        <div className="ml-auto flex flex-none items-center gap-2.5 min-[1181px]:ml-0">
          <ThemeToggle />
          <Link
            href={START_PROJECT.href}
            className="btn bp hidden min-h-12 px-[22px] text-[15px] font-bold min-[1181px]:inline-flex"
          >
            {START_PROJECT.label}
          </Link>
          <MobileMenu />
        </div>
      </div>
    </header>
  );
}

import Link from "next/link";
import { Logo } from "@/components/brand/logo";
import { getShopEnabled } from "@/modules/shop/queries";
import { shopHomeHref } from "@/modules/shop/urls";
import { NewsletterForm } from "./newsletter-form";

const COLUMNS = [
  {
    title: "Studio",
    links: [
      ["About", "/about"],
      ["Work", "/work"],
      ["Team", "/team"],
      ["Careers", "/careers"],
      ["Insights", "/insights"],
      ["Log", "/log"],
    ],
  },
  {
    title: "Services",
    links: [
      ["Product Engineering", "/services/product-engineering"],
      ["Commerce Engineering", "/services/commerce-engineering"],
      ["Websites & Platforms", "/services/websites-platforms"],
      ["AI & Automation", "/services/ai-automation"],
      ["Growth Marketing", "/services/growth-marketing"],
      ["Creative Studio", "/services/creative-studio"],
    ],
  },
  {
    title: "Clients",
    links: [
      ["Contact", "/contact"],
      ["Pay an invoice", "/pay"],
      ["Client login", "/portal"],
    ],
  },
] as const;

/** The shop link appears here only, and only while the admin switch is on. */
export async function SiteFooter() {
  const shopOn = await getShopEnabled().catch(() => false);
  const columns = COLUMNS.map((col) =>
    col.title === "Studio" && shopOn
      ? { ...col, links: [...col.links, ["Shop", shopHomeHref()] as const] }
      : col,
  );
  return (
    <footer className="dk overflow-hidden border-t border-deep-line">
      <div className="mx-auto flex max-w-[1280px] flex-col gap-16 px-10 pt-[88px] pb-9 max-[900px]:gap-14 max-[900px]:px-5 max-[900px]:pt-[72px] max-[900px]:pb-8">
        <div className="grid grid-cols-[1.1fr_1.25fr] gap-14 max-[900px]:grid-cols-1">
          <div className="flex flex-col items-start gap-6">
            <Link href="/" aria-label="shakilxvs home" className="text-on-deep! no-underline">
              <Logo />
            </Link>
            <a
              href="mailto:hey@shakilxvs.com"
              className="font-display text-[clamp(28px,3.3vw,48px)] leading-[1.05] font-bold tracking-[-0.04em] text-on-deep! no-underline hover:underline hover:decoration-lilac hover:decoration-4 hover:underline-offset-8"
            >
              hey@shakilxvs.com
            </a>
            <p className="m-0 max-w-[44ch] text-[17px] text-on-deep2">
              A product and technology studio in Dhaka, working worldwide.
            </p>
            <NewsletterForm />
          </div>
          <div className="grid grid-cols-[.8fr_1.25fr_.9fr] gap-8 max-[640px]:grid-cols-2">
            {columns.map((col) => (
              <div key={col.title}>
                <p className="m-0 mb-3 text-[15px] leading-[1.3] font-bold text-on-deep">{col.title}</p>
                <ul className="m-0 list-none p-0">
                  {col.links.map(([label, href]) => (
                    <li key={href}>
                      <Link
                        href={href}
                        className="flex min-h-[38px] items-center text-base text-on-deep2! no-underline hover:text-on-deep! hover:underline hover:underline-offset-4"
                      >
                        {label}
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </div>
        <div className="flex flex-wrap justify-between gap-3 border-t border-deep-line pt-6 text-sm text-on-deep2">
          <span>© {new Date().getFullYear()} shakilxvs. Founded by Shakil Ahmed.</span>
          <span className="flex flex-wrap gap-x-5 gap-y-2">
            <Link href="/privacy" className="text-on-deep2! no-underline hover:text-on-deep! hover:underline">
              Privacy
            </Link>
            <Link href="/terms" className="text-on-deep2! no-underline hover:text-on-deep! hover:underline">
              Terms
            </Link>
            <span>Everywhere as @shakilxvs</span>
          </span>
        </div>
      </div>
    </footer>
  );
}

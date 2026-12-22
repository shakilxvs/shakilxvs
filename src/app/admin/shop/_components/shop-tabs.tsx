import Link from "next/link";

const TABS = [
  ["Overview", "/admin/shop"],
  ["Orders", "/admin/shop/orders"],
  ["Products", "/admin/shop/products"],
  ["Drops", "/admin/shop/drops"],
] as const;

/** Sub-navigation shared by the shop's admin pages. */
export function ShopTabs({ current }: { current: (typeof TABS)[number][0] }) {
  return (
    <nav aria-label="Shop sections" className="a-filters">
      <div className="seg">
        {TABS.map(([label, href]) => (
          <Link
            key={href}
            href={href}
            className="sg"
            aria-current={label === current ? "page" : undefined}
            aria-pressed={label === current}
            style={{ display: "inline-flex", alignItems: "center", textDecoration: "none" }}
          >
            {label}
          </Link>
        ))}
      </div>
    </nav>
  );
}

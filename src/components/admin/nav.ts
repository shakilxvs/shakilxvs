/** Owner console navigation. Every built admin area is listed here (sidebar + command search). */
export type AdminNavItem = {
  label: string;
  href: string;
  /** 24x24 stroke icon path(s), from the prototype. */
  icon: string;
  group?: "Content" | "Studio";
  /** Search keywords for the command palette. */
  keywords?: string;
  /** "New" shortcut for the command palette. */
  newHref?: string;
  /** Its label, e.g. "New case study". */
  newLabel?: string;
  /** Breadcrumb labels for sub-pages that aren't "new" or an edit (e.g. tabs). */
  sections?: Record<string, string>;
};

export const ADMIN_NAV: AdminNavItem[] = [
  { label: "Overview", href: "/admin", icon: "M4 4h6v8H4zM14 4h6v4h-6zM14 12h6v8h-6zM4 16h6v4H4z", keywords: "dashboard home" },
  {
    label: "Inquiries",
    href: "/admin/inquiries",
    icon: "M3 13h5l2 3h4l2-3h5M5 5h14l2 8v6H3v-6z",
    keywords: "inbox contact briefs leads",
  },
  {
    label: "Payments",
    href: "/admin/payments",
    icon: "M6 3h12v18l-3-2-3 2-3-2-3 2zM9 8h6M9 12h6M9 16h3",
    keywords: "invoices billing proofs receipts bkash nagad wise payoneer bank",
    newHref: "/admin/invoices/new",
    newLabel: "New invoice",
    sections: { methods: "Payment methods" },
  },
  {
    label: "Clients",
    href: "/admin/clients",
    icon: "M9 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7zM2 20v-1a5 5 0 0 1 5-5h4a5 5 0 0 1 5 5v1M16 4a3.5 3.5 0 0 1 0 7M19 14a4 4 0 0 1 3 4v2",
    keywords: "customers billing accounts",
    newHref: "/admin/clients/new",
    newLabel: "New client",
  },
  {
    label: "Contacts",
    href: "/admin/contacts",
    icon: "M5 3h13a1 1 0 0 1 1 1v16a1 1 0 0 1-1 1H5zM3 7h2M3 12h2M3 17h2M12 11a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5zM8 17a4 4 0 0 1 8 0",
    keywords: "email list people applicants clients general import export csv klaviyo audience",
  },
  {
    label: "Email",
    href: "/admin/email",
    icon: "M3 6h18v12H3zM3 7l9 6 9-6",
    keywords: "email center resend templates broadcasts newsletter subscribers suppressions unsubscribe compose quota",
    newHref: "/admin/email/broadcasts/new",
    newLabel: "New broadcast",
    sections: { templates: "Templates", compose: "Compose", signatures: "Signatures", broadcasts: "Broadcasts", suppressions: "Suppressions" },
  },
  {
    label: "Site editor",
    href: "/admin/editor",
    icon: "M3 4h18v16H3zM3 9h18M9 9v11",
    group: "Content",
    keywords: "pages page builder sections home about custom landing seo draft preview publish header menu navigation footer contact announcement 404 500 texts strings microcopy labels theme colours colors fonts radius dark mode",
  },
  {
    label: "Services",
    href: "/admin/services",
    icon: "M12 3l9 5-9 5-9-5zM3 13l9 5 9-5",
    group: "Content",
    keywords: "practices",
    newHref: "/admin/services/new",
    newLabel: "New service",
  },
  {
    label: "Case studies",
    href: "/admin/projects",
    icon: "M4 6h16v12H4zM4 10h16M8 6V4h8v2",
    group: "Content",
    keywords: "work projects case studies portfolio",
    newHref: "/admin/projects/new",
    newLabel: "New case study",
  },
  {
    label: "Insights",
    href: "/admin/posts",
    icon: "M6 3h9l4 4v14H6zM15 3v4h4M9 12h7M9 16h7M9 8h3",
    group: "Content",
    keywords: "posts articles blog",
    newHref: "/admin/posts/new",
    newLabel: "New insight",
  },
  {
    label: "LogBook",
    href: "/admin/log",
    icon: "M4 5h16v14H4zM4 15l4-4 4 4 3-3 5 5M15 9h.01",
    group: "Content",
    keywords: "log photos notes",
    newHref: "/admin/log/new",
    newLabel: "New LogBook entry",
  },
  {
    label: "Testimonials",
    href: "/admin/testimonials",
    icon: "M5 5h14v10H9l-4 4zM9 9h6M9 12h4",
    group: "Content",
    keywords: "reviews quotes clients feedback",
  },
  {
    label: "Logos",
    href: "/admin/logos",
    icon: "M4 7h4v4H4zM10 7h4v4h-4zM16 7h4v4h-4zM4 14h4v4H4zM10 14h4v4h-4z",
    group: "Content",
    keywords: "worked with clients brands strip trusted by",
    newHref: "/admin/logos/new",
    newLabel: "New logo",
  },
  {
    label: "Team",
    href: "/admin/people",
    icon: "M4 5h16v14H4zM11 10a2 2 0 1 1-4 0 2 2 0 0 1 4 0zM6 16a3 3 0 0 1 6 0M15 9h3M15 13h3",
    group: "Studio",
    keywords: "people profiles members",
    newHref: "/admin/people/new",
    newLabel: "New team member",
  },
  {
    label: "Portfolios",
    href: "/admin/portfolios",
    icon: "M7 3h10a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2zM9 7h6M12 11a2 2 0 1 0 0 4 2 2 0 0 0 0-4zM9 18h6",
    group: "Studio",
    keywords: "member pages link in bio subdomain username moderation",
  },
  {
    label: "Careers",
    href: "/admin/jobs",
    icon: "M15 20v-1a4 4 0 0 0-4-4H7a4 4 0 0 0-4 4v1M9 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7zM19 8v6M16 11h6",
    group: "Studio",
    keywords: "jobs roles recruitment hiring post a job application form builder questions applicants form templates",
    newHref: "/admin/jobs/new",
    newLabel: "New role",
    sections: { templates: "Form templates" },
  },
  {
    label: "Shop",
    href: "/admin/shop",
    icon: "M5 8h14l-1 12H6zM9 8V6a3 3 0 0 1 6 0v2",
    group: "Studio",
    keywords: "store orders products drops stock cash on delivery",
    newHref: "/admin/shop/products/new",
    newLabel: "New product",
    sections: { orders: "Orders", products: "Products", drops: "Drops" },
  },
  {
    label: "Applications",
    href: "/admin/applications",
    icon: "M7 3h7l5 5v13H7zM14 3v5h5M10 13h6M10 17h4",
    group: "Studio",
    keywords: "applicants candidates pipeline hiring recruitment cv",
  },
  {
    label: "Forms",
    href: "/admin/forms",
    icon: "M5 4h14v16H5zM8 8h8M8 12h8M8 16h5",
    group: "Studio",
    keywords: "forms library questions builder",
    newHref: "/admin/forms/new",
    newLabel: "New form",
  },
  {
    label: "Announcements",
    href: "/admin/announcements",
    icon: "M4 10v4h3l6 4V6L7 10zM17 9a3 3 0 0 1 0 6",
    group: "Studio",
    keywords: "team hub news notes",
  },
  {
    label: "Assistant",
    href: "/admin/assistant",
    icon: "M4 5h16v11H9l-5 4zM8 9h8M8 12h5",
    group: "Studio",
    keywords: "ai chat bot assistant conversations llm quota",
  },
  {
    label: "Media",
    href: "/admin/media",
    icon: "M3 5h18v14H3zM3 15l5-5 4 4 3-3 6 6M15.5 9.5h.01",
    group: "Studio",
    keywords: "images uploads cloudinary files",
  },
  {
    label: "Audit log",
    href: "/admin/audit",
    icon: "M9 4h6l1 2h3v15H5V6h3zM9 11h6M9 15h4",
    group: "Studio",
    keywords: "history activity log who changed security export csv",
  },
  {
    label: "System",
    href: "/admin/system",
    icon: "M3 12h4l3-8 4 16 3-8h4",
    group: "Studio",
    keywords: "health status database migrations integrations resend cloudinary cron queue errors security two-factor 2fa sign-ins sessions",
  },
  {
    label: "Settings",
    href: "/admin/settings",
    icon: "M4 7h9M17 7h3M4 17h3M11 17h9M15 5v4M9 15v4",
    group: "Studio",
    keywords: "site placeholders socials reply window seo",
  },
];

/** The nav item a path belongs to (longest matching prefix). */
export function navItemFor(pathname: string): AdminNavItem | undefined {
  // Invoice pages live under Payments in the sidebar.
  if (pathname === "/admin/invoices" || pathname.startsWith("/admin/invoices/")) pathname = "/admin/payments/invoices";
  return [...ADMIN_NAV]
    .sort((a, b) => b.href.length - a.href.length)
    .find((n) => pathname === n.href || (n.href !== "/admin" && pathname.startsWith(`${n.href}/`)));
}

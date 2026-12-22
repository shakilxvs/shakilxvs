/** Header navigation. Careers lives in the footer (Studio column), by the owner's request. */
export const MAIN_NAV = [
  { label: "Services", href: "/services" },
  { label: "Work", href: "/work" },
  { label: "About", href: "/about" },
  { label: "Team", href: "/team" },
  { label: "Insights", href: "/insights" },
  { label: "Log", href: "/log" },
] as const;

export const START_PROJECT = { label: "Start a project", href: "/contact" } as const;

export function isActive(pathname: string, href: string) {
  return pathname === href || pathname.startsWith(`${href}/`);
}

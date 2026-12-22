/**
 * Header navigation types. The menu itself is edited in Admin → Site (src/modules/site/globals.ts);
 * Careers and Team live in the footer (Studio column), by the owner's request; About links to Team.
 */
export type MenuLink = { label: string; href: string };
export type MenuItem = MenuLink & { children: MenuLink[] };

export function isActive(pathname: string, href: string) {
  return pathname === href || pathname.startsWith(`${href}/`);
}

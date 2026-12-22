import type { Metadata, Viewport } from "next";
import { notFound } from "next/navigation";
import { siteUrl, PRODUCTION_ORIGIN } from "@/lib/site-url";
import { THEME_FONT_FACES } from "@/modules/site/theme-fonts";
import { getPublicPortfolio } from "@/modules/portfolio/queries";
import { resolveTheme } from "@/modules/portfolio/theme";
import { portfolioPublicUrl, portfolioUrl, subdomainsLive } from "@/modules/portfolio/urls";
import { PortfolioView } from "@/modules/portfolio/view";
import { Beacon } from "./beacon";

type Props = { params: Promise<{ username: string }> };

// Rendered on first visit, then cached; saves revalidate it. The 5-minute window also applies
// scheduled links on time without a rebuild.
export const revalidate = 300;
export const dynamicParams = true;

export async function generateStaticParams() {
  return [];
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { username } = await params;
  const p = await getPublicPortfolio(username);
  if (!p) return { title: { absolute: "Nothing here yet · shakilxvs" }, robots: { index: false } };
  const d = p.data;
  const title = d.seo.title || (d.title ? `${d.name}, ${d.title}` : d.name);
  const description = d.seo.description || d.bio || `${d.name} on shakilxvs.`;
  const canonical = subdomainsLive() ? portfolioPublicUrl(p.username) : portfolioUrl(p.username);
  return {
    title: { absolute: title },
    description,
    alternates: { canonical },
    openGraph: { type: "profile", title, description, url: canonical, siteName: "shakilxvs" },
    twitter: { card: "summary_large_image", title, description },
  };
}

export async function generateViewport({ params }: Props): Promise<Viewport> {
  const { username } = await params;
  const p = await getPublicPortfolio(username);
  if (!p) return {};
  const t = resolveTheme(p.data.theme);
  return t.scheme === "auto"
    ? { themeColor: [{ media: "(prefers-color-scheme: light)", color: t.light.bg }, { media: "(prefers-color-scheme: dark)", color: t.dark.bg }] }
    : { themeColor: t.scheme === "dark" ? t.dark.bg : t.light.bg };
}

export default async function Page({ params }: Props) {
  const { username } = await params;
  const p = await getPublicPortfolio(username);
  if (!p) notFound();
  const origin = subdomainsLive() ? PRODUCTION_ORIGIN : siteUrl();
  const fontFaces = THEME_FONT_FACES[p.data.theme.font as keyof typeof THEME_FONT_FACES];
  return (
    <>
      {/* The chosen font's @font-face rules (self-hosted files); default fonts need none. */}
      {fontFaces ? <style>{fontFaces}</style> : null}
      <PortfolioView
        data={p.data}
        username={p.username}
        projects={p.projects}
        profile={p.profile}
        teamHref={p.teamHandle ? `${origin}/team/${p.teamHandle}` : null}
        vcardHref={portfolioUrl(p.username, "/vcard")}
        siteOrigin={origin}
      />
      <Beacon username={p.username} />
    </>
  );
}

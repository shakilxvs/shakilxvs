import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { ImageResponse } from "next/og";
import { MARK_PATH } from "@/components/brand/mark-path";
import { CLOUD_BASE } from "@/lib/cloudinary-cloud";
import { OG_CONTENT_TYPE, OG_SIZE } from "@/lib/seo/og";
import { getPublicPortfolio } from "@/modules/portfolio/queries";
import { resolveTheme } from "@/modules/portfolio/theme";
import { portfolioHost } from "@/modules/portfolio/proxy-map";

export const alt = "Portfolio on shakilxvs";
export const size = OG_SIZE;
export const contentType = OG_CONTENT_TYPE;
export const revalidate = 300;
export const dynamicParams = true;

export async function generateStaticParams() {
  return [];
}

/** The share card: the member's panel colour, name, title and photo, and their address. */
export default async function Image({ params }: { params: Promise<{ username: string }> }) {
  const { username } = await params;
  const p = await getPublicPortfolio(username);
  const font = await readFile(join(process.cwd(), "assets/fonts/sora-700.woff"));
  const t = p ? resolveTheme(p.data.theme).light : null;
  const panel = t?.panel ?? "#E0B0FF";
  const ink = t?.panelInk ?? "#14112B";
  const name = p?.data.name ?? "shakilxvs";
  const size = name.length > 22 ? 84 : 112;
  const avatar = p?.data.avatar ? `${CLOUD_BASE}/c_fill,g_face,w_360,h_360,f_png/${p.data.avatar.path}` : null;
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", background: t?.bg ?? "#FAF8FF", padding: 40, fontFamily: "Sora" }}>
        <div style={{ flex: 1, display: "flex", flexDirection: "column", justifyContent: "space-between", borderRadius: 44, padding: "56px 64px", background: panel, color: ink, position: "relative" }}>
          <div style={{ display: "flex", fontSize: 30, letterSpacing: "-0.02em", opacity: 0.8 }}>{portfolioHost(p?.username ?? "you")}</div>
          <div style={{ display: "flex", flexDirection: "column" }}>
            <div style={{ display: "flex", fontSize: size, lineHeight: 0.95, letterSpacing: "-0.05em", maxWidth: 760 }}>{name}</div>
            {p?.data.title ? <div style={{ display: "flex", fontSize: 36, marginTop: 20, letterSpacing: "-0.02em" }}>{p.data.title}</div> : null}
          </div>
          <div style={{ display: "flex", alignItems: "center", gap: 14, fontSize: 28, letterSpacing: "-0.03em" }}>
            <svg width="36" height="36" viewBox="0 0 1024 1024">
              <path d={MARK_PATH} fill={ink} />
            </svg>
            shakilxvs
          </div>
          {avatar ? (
            <img src={avatar} width={280} height={280} alt="" style={{ position: "absolute", top: 56, right: 64, borderRadius: 64, border: "8px solid #FFFFFF", transform: "rotate(-4deg)", objectFit: "cover" }} />
          ) : null}
        </div>
      </div>
    ),
    { ...OG_SIZE, fonts: [{ name: "Sora", data: font, weight: 700, style: "normal" }] },
  );
}

import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { ImageResponse } from "next/og";
import { MARK_PATH } from "@/components/brand/mark-path";

export const OG_SIZE = { width: 1200, height: 630 } as const;
export const OG_CONTENT_TYPE = "image/png";

const PASTELS = ["#E0B0FF", "#F7D9BC", "#A8C3BC", "#ADEBB3", "#FFFFC5", "#FFB5C0"] as const;

let font: Promise<Buffer> | null = null;
function sora() {
  font ??= readFile(join(process.cwd(), "assets/fonts/sora-700.woff"));
  return font;
}

/**
 * Branded Open Graph card: pastel panel, kicker, title, mark and wordmark. Rendered at build
 * time for static routes (no request data), so it costs nothing per visit.
 */
export async function renderOg({ title, kicker, pastel = 1 }: { title: string; kicker?: string; pastel?: 1 | 2 | 3 | 4 | 5 | 6 }) {
  const size = title.length > 60 ? 60 : title.length > 36 ? 72 : 88;
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", background: "#FAF8FF", padding: 40, fontFamily: "Sora" }}>
        <div
          style={{
            flex: 1,
            display: "flex",
            flexDirection: "column",
            justifyContent: "space-between",
            borderRadius: 40,
            padding: "56px 64px",
            background: PASTELS[pastel - 1],
            color: "#14112B",
          }}
        >
          {kicker ? (
            <div style={{ display: "flex" }}>
              <div style={{ display: "flex", fontSize: 26, padding: "10px 22px", borderRadius: 999, background: "rgba(255,255,255,0.7)" }}>{kicker}</div>
            </div>
          ) : (
            <div style={{ display: "flex" }} />
          )}
          <div style={{ display: "flex", fontSize: size, lineHeight: 1.02, letterSpacing: "-0.045em", maxWidth: 980 }}>{title}</div>
          <div style={{ display: "flex", alignItems: "center", gap: 16, fontSize: 32, letterSpacing: "-0.03em" }}>
            <svg width="44" height="44" viewBox="0 0 1024 1024">
              <path d={MARK_PATH} fill="#14112B" />
            </svg>
            shakilxvs
          </div>
        </div>
      </div>
    ),
    { ...OG_SIZE, fonts: [{ name: "Sora", data: await sora(), weight: 700, style: "normal" }] },
  );
}

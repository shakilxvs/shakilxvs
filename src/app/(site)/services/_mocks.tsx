import type { CSSProperties, ReactNode } from "react";
import { OpsConsoleMock, StoreBagMock, SupportInboxMock } from "@/components/mocks/mocks";
import { PlayIcon } from "@/components/ui/icons";
import s from "./services.module.css";

/*
 * Product UI previews for the services pages, drawn in HTML/CSS with made-up data. The hero
 * previews sit in a BrowserFrame with a plain caption (never a web address or a sample label).
 */

const display: CSSProperties = { fontFamily: "var(--font-display)", fontWeight: 700, lineHeight: 1.2 };
const muted: CSSProperties = { color: "var(--ink3)" };
const GROWTH = [22, 30, 28, 40, 46, 58, 70, 88];

/* ---------- Hero previews (practice pages) ---------- */

type Hero = { url: string; label: string; panel: ReactNode };

/** Hero preview per practice: shared mocks where they fit, page-local ones for the rest. */
export const HERO_MOCKS: Record<string, Hero> = {
  "product-engineering": { url: "Ops console, today", label: "Illustration of an operations console", panel: <OpsConsoleMock /> },
  "commerce-engineering": { url: "Storefront, your bag", label: "Illustration of a storefront with a shopping bag", panel: <StoreBagMock /> },
  "websites-platforms": { url: "Company site and page editor", label: "Illustration of a company website with a page editor", panel: <SiteMock /> },
  "ai-automation": { url: "Support inbox", label: "Illustration of a support inbox with a drafted reply", panel: <SupportInboxMock /> },
  "growth-marketing": { url: "Growth report", label: "Illustration of a growth report with visits and leads", panel: <GrowthMock /> },
  "creative-studio": { url: "Launch film edit", label: "Illustration of a video edit with export sets", panel: <CreativeMock /> },
};

/** Websites & Platforms: a company home page next to the CMS editor that runs it. */
function SiteMock() {
  return (
    <div className="m2 mb">
      <div style={{ display: "flex", flexDirection: "column" }}>
        <div style={{ display: "flex", alignItems: "center", gap: 22, flexWrap: "wrap", padding: "18px 24px", borderBottom: "1px solid var(--line)" }}>
          <strong style={{ ...display, fontSize: 18, lineHeight: 1, marginRight: "auto" }}>Northline Freight</strong>
          <span className="hide-s" style={{ color: "var(--ink2)" }}>
            Services
          </span>
          <span className="hide-s" style={{ color: "var(--ink2)" }}>
            Tracking
          </span>
          <span className="hide-s" style={{ color: "var(--ink2)" }}>
            About
          </span>
          <Pill>Get a quote</Pill>
        </div>
        <div style={{ padding: "36px 28px", display: "flex", flexDirection: "column", alignItems: "flex-start", gap: 16, flex: 1, justifyContent: "center" }}>
          <span className="pill p-a">Road and sea freight</span>
          <strong style={{ ...display, fontSize: "clamp(26px, 3vw, 40px)", lineHeight: 1.05, letterSpacing: "-0.04em", maxWidth: "14ch" }}>
            Freight that shows up on time.
          </strong>
          <span style={{ color: "var(--ink2)", maxWidth: "38ch" }}>Live tracking, clear prices and one contact for every shipment.</span>
          <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
            <Pill>Get a quote</Pill>
            <span style={{ display: "inline-flex", alignItems: "center", minHeight: 36, padding: "0 16px", borderRadius: 999, boxShadow: "inset 0 0 0 1.5px var(--line)", fontWeight: 600 }}>
              Track a shipment
            </span>
          </div>
        </div>
      </div>
      <div className="cart" style={{ borderLeft: "1px solid var(--line)", padding: 22, display: "flex", flexDirection: "column", gap: 14, background: "var(--bg)" }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
          <strong style={{ ...display, fontSize: 18, lineHeight: 1 }}>Edit page</strong>
          <span className="pill p-ok">Published</span>
        </div>
        <EditField label="Headline" value="Freight that shows up on time." />
        <EditField label="Button" value="Get a quote" />
        <EditField label="Search title" value="Road and sea freight | Northline" />
        <div style={{ display: "flex", justifyContent: "space-between", fontSize: 13, ...muted, marginTop: "auto" }}>
          <span>Saved 2 min ago</span>
          <span>Version 14</span>
        </div>
        <span className="btn-mock">Publish changes</span>
      </div>
    </div>
  );
}

function EditField({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <div style={{ fontSize: 12.5, fontWeight: 600, ...muted, marginBottom: 6 }}>{label}</div>
      <div style={{ padding: "10px 12px", borderRadius: 10, background: "var(--surface)", boxShadow: "inset 0 0 0 1.5px var(--line)" }}>{value}</div>
    </div>
  );
}

/** Growth Marketing: a monthly report with visits, leads and channels. */
function GrowthMock() {
  const channels: [string, string, string, string, string][] = [
    ["Search", "4,210", "96", "p-ok", "Up"],
    ["Meta Ads", "1,880", "54", "p-a", "Steady"],
    ["Google Ads", "1,320", "41", "p-ok", "Up"],
    ["Email", "640", "22", "p-w", "Check"],
  ];
  return (
    <div className="m3 mb" style={{ gridTemplateColumns: "1.3fr 1fr" }}>
      <div style={{ padding: "22px 24px", display: "flex", flexDirection: "column", gap: 18 }}>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12 }}>
          <div>
            <strong style={{ ...display, fontSize: 22 }}>This month</strong> <span style={{ ...muted, marginLeft: 6 }}>All channels</span>
          </div>
          <span className="pill p-a" style={{ height: 34, padding: "0 14px" }}>
            Export
          </span>
        </div>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 12 }}>
          <Kpi label="Visits" value="8,050" />
          <Kpi label="Leads" value="213" />
          <Kpi label="Cost per lead" value="$14" />
        </div>
        <div className="kp" style={{ display: "flex", flexDirection: "column", flex: 1 }}>
          <div style={{ fontWeight: 700 }}>Organic visits by week</div>
          <div style={{ flex: 1, display: "flex", alignItems: "flex-end", gap: 8, minHeight: 120, paddingTop: 12 }}>
            <Bars heights={GROWTH} />
          </div>
        </div>
      </div>
      <div style={{ padding: "22px 24px", borderLeft: "1px solid var(--line)" }}>
        <strong style={{ ...display, fontSize: 20, lineHeight: 1, display: "block", marginBottom: 10 }}>By channel</strong>
        <div style={{ display: "grid", gridTemplateColumns: "1fr 60px 44px 64px", gap: 10, fontSize: 12.5, fontWeight: 600, ...muted, padding: "8px 0" }}>
          <span>Channel</span>
          <span>Visits</span>
          <span>Leads</span>
          <span>Trend</span>
        </div>
        {channels.map(([name, visits, leads, pill, trend]) => (
          <div key={name} className="row" style={{ display: "grid", gridTemplateColumns: "1fr 60px 44px 64px", gap: 10 }}>
            <strong>{name}</strong>
            <span>{visits}</span>
            <span>{leads}</span>
            <span>
              <span className={`pill ${pill}`}>{trend}</span>
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}

/** Creative Studio: a video edit with a timeline and export sets. */
function CreativeMock() {
  const tracks: [string, [number, number, string][]][] = [
    ["Video", [[0, 34, "var(--p1)"], [35, 30, "var(--p3)"], [66, 34, "var(--p6)"]]],
    ["Titles", [[6, 18, "var(--accent)"], [52, 22, "var(--accent)"]]],
    ["Audio", [[0, 100, "var(--p4)"]]],
  ];
  const exports: [string, string, string, string][] = [
    ["Reels", "9:16", "p-ok", "Ready"],
    ["Feed", "1:1", "p-ok", "Ready"],
    ["YouTube", "16:9", "p-a", "Rendering"],
  ];
  return (
    <div className="m2 mb">
      <div style={{ padding: "22px 24px", display: "flex", flexDirection: "column", gap: 16 }}>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12 }}>
          <strong style={{ ...display, fontSize: 20, lineHeight: 1 }}>Launch film</strong>
          <span style={muted}>0:45</span>
        </div>
        <div className="ph" style={{ minHeight: 190, flex: 1, borderRadius: 16 }}>
          <span className="play">
            <PlayIcon />
          </span>
          <span>Preview, 0:16 of 0:45</span>
        </div>
        <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
          {tracks.map(([name, clips]) => (
            <div key={name} style={{ display: "grid", gridTemplateColumns: "56px 1fr", gap: 10, alignItems: "center" }}>
              <span style={{ fontSize: 12.5, fontWeight: 600, ...muted }}>{name}</span>
              <span style={{ position: "relative", height: 22, borderRadius: 6, background: "var(--bg2)" }}>
                {clips.map(([left, width, bg]) => (
                  <span key={left} style={{ position: "absolute", top: 0, bottom: 0, left: `${left}%`, width: `${width}%`, borderRadius: 6, background: bg }} />
                ))}
              </span>
            </div>
          ))}
        </div>
      </div>
      <div className="cart" style={{ borderLeft: "1px solid var(--line)", padding: 22, display: "flex", flexDirection: "column", gap: 14 }}>
        <strong style={{ ...display, fontSize: 18, lineHeight: 1 }}>Export sets</strong>
        {exports.map(([name, ratio, pill, status]) => (
          <div key={name} style={{ display: "flex", gap: 12, alignItems: "center" }}>
            <span style={{ width: 40, height: 40, borderRadius: 10, background: "var(--tint)", flex: "none", display: "flex", alignItems: "center", justifyContent: "center", fontSize: 11.5, fontWeight: 700, color: "var(--ink2)" }}>
              {ratio}
            </span>
            <strong style={{ flex: 1 }}>{name}</strong>
            <span className={`pill ${pill}`}>{status}</span>
          </div>
        ))}
        <span className="btn-mock" style={{ marginTop: "auto" }}>
          Send for review
        </span>
      </div>
    </div>
  );
}

/* ---------- Small pieces ---------- */

function Pill({ children }: { children: ReactNode }) {
  return (
    <span style={{ display: "inline-flex", alignSelf: "flex-start", alignItems: "center", minHeight: 36, padding: "0 16px", borderRadius: 999, background: "var(--accent)", color: "var(--accent-ink)", fontWeight: 700 }}>
      {children}
    </span>
  );
}

function Bars({ heights }: { heights: number[] }) {
  return (
    <>
      {heights.map((h, i) => (
        <span key={i} style={{ flex: 1, height: `${h}%`, borderRadius: "6px 6px 2px 2px", background: "var(--accent)" }} />
      ))}
    </>
  );
}

function Progress({ pct }: { pct: number }) {
  return (
    <div style={{ height: 5, borderRadius: 99, background: "var(--line)" }}>
      <div style={{ width: `${pct}%`, height: "100%", borderRadius: 99, background: "var(--accent)" }} />
    </div>
  );
}

function Kpi({ label, value }: { label: string; value: string }) {
  return (
    <div className="kp">
      <div className="kl">{label}</div>
      <div className="kv">{value}</div>
    </div>
  );
}

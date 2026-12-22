import type { CSSProperties } from "react";
import { StarIcon } from "@/components/ui/icons";
import s from "./mocks.module.css";

/*
 * Product UI previews drawn in HTML/CSS with made-up data (no real clients, no web addresses). They stand in for screenshots. Shared by home, services and work pages.
 */

const display: CSSProperties = { fontFamily: "var(--font-display)", fontWeight: 700, lineHeight: 1.2 };
const muted: CSSProperties = { color: "var(--ink3)" };

/** Platforms: an operations console (orders, picking, late). */
export function OpsConsoleMock() {
  const bars = [38, 62, 84, 70, 96, 78, 54, 40];
  return (
    <div className="m1 mb">
      <div className="side" style={{ background: "var(--bg)", padding: "18px 12px", fontSize: 14 }}>
        <span style={{ ...display, fontSize: 15, color: "var(--ink)", paddingBottom: 14 }}>Ops console</span>
        <span style={{ background: "var(--accent-soft)", color: "var(--accent)" }}>Overview</span>
        <span>Orders</span>
        <span>Inventory</span>
        <span>Receiving</span>
        <span>Returns</span>
        <span>Reports</span>
      </div>
      <div className={s.opsMain}>
        <div className={s.opsHead}>
          <div className={s.opsTitle}>
            <strong style={{ ...display, fontSize: 22 }}>Today</strong>
            <span style={muted}>Warehouse A</span>
          </div>
          <span className="pill p-a" style={{ height: 34, padding: "0 14px" }}>
            New order
          </span>
        </div>
        <div className={s.kpis}>
          <Kpi label="Orders" value="1,284" note="+8% on last week" noteColor="var(--ok)" />
          <Kpi label="Picked" value="86%" note="1,104 of 1,284" noteColor="var(--ink3)" />
          <Kpi label="Late" value="12" note="Needs a look" noteColor="var(--warn)" valueColor="var(--warn)" />
        </div>
        <div className={s.opsBody}>
          <div style={{ minWidth: 0 }}>
            <div style={{ fontWeight: 700, marginBottom: 4 }}>Latest orders</div>
            <OrderRow id="#4821" who="Northwind Retail" pill="p-a" status="Picking" />
            <OrderRow id="#4820" who="Lumen Home" pill="p-ok" status="Packed" />
            <OrderRow id="#4819" who="Harbor Goods" pill="p-w" status="Late" />
          </div>
          <div className={`kp ${s.chart}`}>
            <div style={{ fontWeight: 700 }}>Orders by hour</div>
            <div className={s.bars}>
              {bars.map((h, i) => (
                <span key={i} style={{ height: `${h}%` }} />
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

function Kpi({ label, value, note, noteColor, valueColor }: { label: string; value: string; note: string; noteColor: string; valueColor?: string }) {
  return (
    <div className="kp">
      <div className="kl">{label}</div>
      <div className="kv" style={valueColor ? { color: valueColor } : undefined}>
        {value}
      </div>
      <div className="ks" style={{ fontSize: 12.5, color: noteColor, fontWeight: 600 }}>
        {note}
      </div>
    </div>
  );
}

function OrderRow({ id, who, pill, status }: { id: string; who: string; pill: string; status: string }) {
  return (
    <div className="row">
      <strong className={s.oid}>{id}</strong>
      <span className={s.who}>{who}</span>
      <span className={`pill ${pill}`}>{status}</span>
    </div>
  );
}

type Garment = "overshirt" | "trousers" | "polo";

/** Commerce: a storefront grid and a bag. */
export function StoreBagMock() {
  const products: [string, string, Garment][] = [
    ["Overshirt, sand", "$68", "overshirt"],
    ["Wide trousers", "$74", "trousers"],
    ["Knit polo", "$52", "polo"],
  ];
  return (
    <div className={`m2 mb ${s.store}`}>
      <div className={s.storeMain}>
        <div className={s.storeNav}>
          <strong className={s.brand} style={{ ...display, fontSize: 20, lineHeight: 1 }}>
            Linen &amp; Co
          </strong>
          <span style={{ fontWeight: 600 }}>New in</span>
          <span className={s.navMid} style={{ color: "var(--ink2)" }}>
            Shirts
          </span>
          <span className={s.navWide} style={{ color: "var(--ink2)" }}>
            Trousers
          </span>
        </div>
        <div className={s.products}>
          {products.map(([name, price, art]) => (
            <div key={name} style={{ minWidth: 0 }}>
              <div className={s.art}>
                <GarmentArt kind={art} />
              </div>
              <div className={s.pname}>{name}</div>
              <div style={{ color: "var(--ink2)" }}>{price}</div>
            </div>
          ))}
        </div>
      </div>
      <div className={`cart ${s.cart}`}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline" }}>
          <strong style={{ ...display, fontSize: 20, lineHeight: 1 }}>Your bag</strong>
          <span style={muted}>2 items</span>
        </div>
        <BagLine name="Overshirt, sand" size="Size M" price="$68" art="overshirt" />
        <BagLine name="Knit polo" size="Size L" price="$52" art="polo" />
        <div style={{ display: "flex", justifyContent: "space-between", fontWeight: 700, fontSize: 16, marginTop: "auto" }}>
          <span>Subtotal</span>
          <span>$120</span>
        </div>
        <span className="btn-mock" style={{ minHeight: 46 }}>
          Check out
        </span>
      </div>
    </div>
  );
}

export function BagLine({ name, size, price, art }: { name: string; size: string; price: string; art?: Garment }) {
  return (
    <div style={{ display: "flex", gap: 12, alignItems: "center" }}>
      <span className={`${s.art} ${s.bagArt}`}>{art ? <GarmentArt kind={art} /> : null}</span>
      <span style={{ flex: 1, minWidth: 0 }}>
        <strong style={{ display: "block" }}>{name}</strong>
        <span style={muted}>{size}</span>
      </span>
      <strong>{price}</strong>
    </div>
  );
}

/* Garment drawings for the storefront: flat-lay shapes in the product's own colour, outlined like
   the site's other drawings. The colours belong to the products, so they stay the same in both themes. */
const GARMENT_INK: Record<Garment, { fill: string; line: string; detail: string }> = {
  overshirt: { fill: "#dcc49c", line: "#5e4b30", detail: "#f6eddc" },
  trousers: { fill: "#7f866a", line: "#3d4130", detail: "#c9cdb4" },
  polo: { fill: "#c98a6c", line: "#6a3c2b", detail: "#f3dfd4" },
};

function GarmentArt({ kind }: { kind: Garment }) {
  const c = GARMENT_INK[kind];
  return (
    <svg viewBox="0 0 120 150" aria-hidden="true" focusable="false">
      <ellipse cx="60" cy="141" rx="44" ry="5" fill="rgb(20 17 43 / 0.1)" />
      <g stroke={c.line} strokeWidth="1.8" strokeLinejoin="round" strokeLinecap="round" fill={c.fill}>
        {kind === "overshirt" ? (
          <>
            <path d="M38 28 L50 21 Q60 26 70 21 L82 28 L104 44 L113 92 L100 96 L90 62 L91 128 Q60 133 29 128 L30 62 L20 96 L7 92 L16 44 Z" />
            <path d="M60 36 V129 M11 84 L22 86 M101 86 L112 84 M36 57 H51 M69 57 H84" fill="none" />
            <rect x="36" y="52" width="15" height="15" rx="2" fill="none" />
            <rect x="69" y="52" width="15" height="15" rx="2" fill="none" />
            <path d="M50 21 L60 36 L54 41 L45 26 Z M70 21 L60 36 L66 41 L75 26 Z" fill={c.detail} />
            {[50, 70, 90, 110].map((y) => (
              <circle key={y} cx="63.5" cy={y} r="1.9" fill={c.detail} />
            ))}
          </>
        ) : kind === "trousers" ? (
          <>
            <path d="M32 18 H88 L97 134 L66 136 L60 62 L54 136 L23 134 Z" />
            <path d="M32 27 H88 M60 27 V50 Q60 55 55 56 M35 29 Q41 42 50 30 M85 29 Q79 42 70 30" fill="none" />
            <path d="M45 66 L40 130 M75 66 L80 130" fill="none" opacity="0.45" />
            {[41, 58, 75].map((x) => (
              <rect key={x} x={x} y="18" width="4" height="9" rx="1" fill={c.detail} />
            ))}
          </>
        ) : (
          <>
            <path d="M40 27 L52 20 Q60 25 68 20 L80 27 L103 41 L96 64 L86 60 L87 127 Q60 132 33 127 L34 60 L24 64 L17 41 Z" />
            <path d="M57 34 V56 H63 V34 M26 58 L35 55 M85 55 L94 58 M34 120 Q60 125 86 120" fill="none" />
            <path d="M52 20 L60 34 L55 38 L47 24 Z M68 20 L60 34 L65 38 L73 24 Z" fill={c.detail} />
            <circle cx="60" cy="42" r="1.7" fill={c.detail} />
            <circle cx="60" cy="50" r="1.7" fill={c.detail} />
          </>
        )}
      </g>
    </svg>
  );
}

/** AI & automation: a support inbox with a drafted reply waiting for approval. */
export function SupportInboxMock() {
  const flow: [string, string, string][] = [
    ["Email received", "From a customer", "09:12"],
    ["Order found", "#4821 in Orders", "09:12"],
    ["Courier checked", "In transit", "09:12"],
    ["Reply drafted", "By the assistant", "09:13"],
    ["Waiting for approval", "Support team", "now"],
  ];
  return (
    <div className={`m3 mb ${s.inbox}`}>
      <div className={s.thread}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
          <strong style={{ ...display, fontSize: 20, lineHeight: 1 }}>Support inbox</strong>
          <span className="pill p-a">Assistant on</span>
        </div>
        <div className="bub" style={{ background: "var(--bg2)" }}>
          Hi, where is my order #4821? It was meant to arrive yesterday.
        </div>
        <div className="bub" style={{ alignSelf: "flex-end", background: "var(--accent-soft)", border: "1.5px dashed var(--accent)" }}>
          <div style={{ fontSize: 12.5, fontWeight: 700, color: "var(--accent)", marginBottom: 4 }}>Draft reply, needs approval</div>
          Sorry for the wait. Order #4821 left our warehouse this morning and should reach you on Thursday.
        </div>
        <div style={{ display: "flex", gap: 10, marginTop: "auto" }}>
          <span className="btn-mock" style={{ flex: 1 }}>
            Approve and send
          </span>
          <span className="btn-mock" style={{ flex: "0 0 96px", background: "transparent", color: "var(--ink)", boxShadow: "inset 0 0 0 1.5px var(--line)", fontWeight: 600 }}>
            Edit
          </span>
        </div>
      </div>
      <div className={s.flow}>
        <strong style={{ ...display, fontSize: 20, lineHeight: 1, display: "block", marginBottom: 10 }}>What the workflow did</strong>
        {flow.map(([t, d, at], i) => (
          <div key={t} className={`stp ${s.step}`}>
            <span className={`ck ${i < 4 ? "ck-done" : "ck-now"}`}>{i < 4 ? "✓" : "5"}</span>
            <span>
              <strong style={{ display: "block", fontSize: 15 }}>{t}</strong>
              <span style={muted}>{d}</span>
            </span>
            <span style={{ ...muted, fontSize: 13 }}>{at}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

/** Apps: a delivery-tracking phone screen with a push note and a rating card. */
export function ParcelAppMock() {
  const track: [string, string, "ck-done" | "ck-now" | "ck-todo", string][] = [
    ["Ordered", "Mon, 9:12 am", "ck-done", "✓"],
    ["Packed", "Mon, 11:40 am", "ck-done", "✓"],
    ["On the way", "With the courier", "ck-now", "3"],
    ["Delivered", "Today", "ck-todo", "4"],
  ];
  return (
    <div className="mb" style={{ display: "flex", alignItems: "center", justifyContent: "center", gap: 36, padding: "28px 24px 0", background: "var(--bg)", overflow: "hidden" }}>
      <div className="fl cx">
        <div style={{ display: "flex", gap: 10, alignItems: "center", marginBottom: 8 }}>
          <span style={{ width: 28, height: 28, borderRadius: 8, background: "var(--accent)" }} />
          <strong>Parcel</strong>
          <span style={{ marginLeft: "auto", ...muted, fontSize: 12.5 }}>now</span>
        </div>
        <strong style={{ display: "block" }}>Your order is on the way</strong>
        <span style={{ color: "var(--ink2)" }}>Arriving today, 4 to 6 pm.</span>
      </div>
      <div className="phn" style={{ alignSelf: "flex-end" }}>
        <div style={{ padding: "14px 20px 0", display: "flex", justifyContent: "space-between", fontSize: 12.5, fontWeight: 700 }}>
          <span>9:41</span>
          <span>5G</span>
        </div>
        <div style={{ padding: "14px 18px 22px", display: "flex", flexDirection: "column", gap: 14 }}>
          <strong style={{ ...display, fontSize: 20 }}>Order #4821</strong>
          <div style={{ padding: 16, borderRadius: 18, background: "var(--accent)", color: "var(--accent-ink)" }}>
            <div style={{ fontSize: 13, fontWeight: 600, opacity: 0.9 }}>Arriving today</div>
            <div style={{ ...display, fontSize: 30, lineHeight: 1.1, letterSpacing: "-0.03em" }}>4 to 6 pm</div>
          </div>
          {track.map(([t, d, ck, n]) => (
            <div key={t} style={{ display: "flex", gap: 12, alignItems: "center" }}>
              <span className={`ck ${ck}`}>{n}</span>
              <span style={{ flex: 1 }}>
                <strong style={{ display: "block", fontSize: 14.5 }}>{t}</strong>
                <span style={{ ...muted, fontSize: 13 }}>{d}</span>
              </span>
            </div>
          ))}
        </div>
      </div>
      <div className="fl cx">
        <strong style={{ display: "block", marginBottom: 10 }}>Rate your delivery</strong>
        <div style={{ display: "flex", gap: 6, color: "var(--accent)" }}>
          {[1, 2, 3, 4, 5].map((s) => (
            <StarIcon key={s} />
          ))}
        </div>
      </div>
    </div>
  );
}

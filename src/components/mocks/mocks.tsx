import type { CSSProperties } from "react";
import { StarIcon } from "@/components/ui/icons";

/*
 * Product UI previews drawn in HTML/CSS with sample data. They stand in for screenshots and are
 * always labelled "Sample data" by their frame. Shared by home, services and work pages.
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
      <div style={{ padding: "22px 24px", display: "flex", flexDirection: "column", gap: 18 }}>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12 }}>
          <div>
            <strong style={{ ...display, fontSize: 22 }}>Today</strong> <span style={{ ...muted, marginLeft: 6 }}>Warehouse A</span>
          </div>
          <span className="pill p-a" style={{ height: 34, padding: "0 14px" }}>
            New order
          </span>
        </div>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 12 }}>
          <Kpi label="Orders" value="1,284" note="+8% on last week" noteColor="var(--ok)" />
          <Kpi label="Picked" value="86%" note="1,104 of 1,284" noteColor="var(--ink3)" />
          <Kpi label="Late" value="12" note="Needs a look" noteColor="var(--warn)" valueColor="var(--warn)" />
        </div>
        <div className="m3" style={{ gap: 20, gridTemplateColumns: "1.35fr 1fr" }}>
          <div>
            <div style={{ fontWeight: 700, marginBottom: 4 }}>Latest orders</div>
            <OrderRow id="#4821" who="Northwind Retail" pill="p-a" status="Picking" />
            <OrderRow id="#4820" who="Lumen Home" pill="p-ok" status="Packed" />
            <OrderRow id="#4819" who="Harbor Goods" pill="p-w" status="Late" />
          </div>
          <div className="kp side-c" style={{ display: "flex", flexDirection: "column" }}>
            <div style={{ fontWeight: 700 }}>Orders by hour</div>
            <div style={{ flex: 1, display: "flex", alignItems: "flex-end", gap: 8, minHeight: 110, paddingTop: 12 }}>
              {bars.map((h, i) => (
                <span key={i} style={{ flex: 1, height: `${h}%`, borderRadius: "6px 6px 2px 2px", background: "var(--accent)" }} />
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
      <strong style={{ width: 64 }}>{id}</strong>
      <span style={{ flex: 1 }}>{who}</span>
      <span className={`pill ${pill}`}>{status}</span>
    </div>
  );
}

/** Commerce: a storefront grid and a bag. */
export function StoreBagMock() {
  const products: [string, string][] = [
    ["Overshirt, sand", "$68"],
    ["Wide trousers", "$74"],
    ["Knit polo", "$52"],
  ];
  return (
    <div className="m2 mb">
      <div style={{ padding: "22px 24px", display: "flex", flexDirection: "column", gap: 18 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 22, flexWrap: "wrap" }}>
          <strong style={{ ...display, fontSize: 20, lineHeight: 1, marginRight: "auto" }}>Linen &amp; Co</strong>
          <span style={{ fontWeight: 600 }}>New in</span>
          <span style={{ color: "var(--ink2)" }}>Shirts</span>
          <span style={{ color: "var(--ink2)" }}>Trousers</span>
        </div>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 16 }}>
          {products.map(([name, price]) => (
            <div key={name}>
              <div className="pimg">Product photo</div>
              <div style={{ fontWeight: 600, marginTop: 10 }}>{name}</div>
              <div style={{ color: "var(--ink2)" }}>{price}</div>
            </div>
          ))}
        </div>
      </div>
      <div className="cart" style={{ borderLeft: "1px solid var(--line)", padding: 22, display: "flex", flexDirection: "column", gap: 14 }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline" }}>
          <strong style={{ ...display, fontSize: 20, lineHeight: 1 }}>Your bag</strong>
          <span style={muted}>2 items</span>
        </div>
        <BagLine name="Overshirt, sand" size="Size M" price="$68" />
        <BagLine name="Knit polo" size="Size L" price="$52" />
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

export function BagLine({ name, size, price }: { name: string; size: string; price: string }) {
  return (
    <div style={{ display: "flex", gap: 12, alignItems: "center" }}>
      <span style={{ width: 52, height: 64, borderRadius: 10, background: "var(--tint)", flex: "none" }} />
      <span style={{ flex: 1 }}>
        <strong style={{ display: "block" }}>{name}</strong>
        <span style={muted}>{size}</span>
      </span>
      <strong>{price}</strong>
    </div>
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
    <div className="m3 mb">
      <div style={{ padding: "22px 24px", display: "flex", flexDirection: "column", gap: 14, borderRight: "1px solid var(--line)" }}>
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
      <div style={{ padding: "22px 24px" }}>
        <strong style={{ ...display, fontSize: 20, lineHeight: 1, display: "block", marginBottom: 10 }}>What the workflow did</strong>
        {flow.map(([t, d, at], i) => (
          <div key={t} className="stp">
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

/** Compact card mocks for work tiles without a screenshot. */
export function ReceivingCardMock() {
  const rows: [string, string, number][] = [
    ["Overshirt, M", "48 of 60", 80],
    ["Trousers, 32", "60 of 60", 100],
    ["Knit polo, L", "12 of 40", 30],
  ];
  return (
    <div className="fr">
      <div style={{ padding: "14px 16px", display: "flex", justifyContent: "space-between", alignItems: "center", borderBottom: "1px solid var(--line)" }}>
        <strong style={{ ...display, fontSize: 16, lineHeight: 1 }}>Receiving, dock 2</strong>
        <span className="pill p-ok">Live</span>
      </div>
      <div style={{ padding: "14px 16px 16px", display: "flex", flexDirection: "column", gap: 12 }}>
        <div style={{ padding: "10px 12px", borderRadius: 10, boxShadow: "inset 0 0 0 2px var(--accent)", ...muted }}>Scan a SKU</div>
        {rows.map(([n, q, pct]) => (
          <div key={n}>
            <div style={{ display: "flex", justifyContent: "space-between", fontWeight: 600, marginBottom: 6 }}>
              <span>{n}</span>
              <span>{q}</span>
            </div>
            <div style={{ height: 7, borderRadius: 99, background: "var(--line)" }}>
              <div style={{ width: `${pct}%`, height: "100%", borderRadius: 99, background: pct === 100 ? "var(--ok)" : "var(--accent)" }} />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

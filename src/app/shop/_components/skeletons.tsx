import type { CSSProperties, ReactNode } from "react";
import { getStrings } from "@/modules/site/site-queries";
import { CartSkeleton } from "../cart/cart-view";
import s from "../shop.module.css";

/** One grey block, sized like the text or control it stands in for. */
function Sk({ w = "100%", h = 16, r, className, style }: { w?: number | string; h?: number | string; r?: number; className?: string; style?: CSSProperties }) {
  return <span className={`${s.sk} ${className ?? ""}`} style={{ width: w, height: h, borderRadius: r, ...style }} />;
}

/**
 * A page streaming in: the same boxes as the real layout, so nothing moves when it arrives. The
 * spoken status is from Admin → Texts ("shop.loading"). Only for routes that never answer 404:
 * a loading boundary starts the response with 200, so a missing product or Drop would lose its
 * 404 (those pages are cached and render at once anyway).
 */
async function Loading({ children, className }: { children: ReactNode; className?: string }) {
  const t = await getStrings();
  return (
    <div className={className} aria-busy="true">
      <p className="sr-only" role="status">
        {t["shop.loading"]}
      </p>
      <div aria-hidden="true">{children}</div>
    </div>
  );
}

/** Order page: number and heading, the progress bar, items and the summary. */
export function OrderSkeleton() {
  return (
    <Loading className={`w ${s.page}`}>
      <div className={s.pageHead}>
        <Sk w={240} h={18} />
        <Sk w="60%" h={64} r={10} />
        <Sk w="50%" h={20} />
      </div>
      <div className={s.progress}>
        {[0, 1, 2, 3, 4].map((i) => (
          <span key={i} className={s.sk} style={{ height: 8, borderRadius: 4 }} />
        ))}
      </div>
      <div className={s.cartGrid}>
        <div className={s.stack}>
          <Sk w={90} h={24} />
          <div className={s.panel}>
            <div className={s.line}>
              <span className={s.lineInfo}>
                <Sk w="50%" h={20} />
                <Sk w="30%" />
              </span>
              <Sk w={88} />
            </div>
          </div>
        </div>
        <div className={s.summary}>
          <Sk />
          <Sk w="70%" />
          <Sk h={52} r={10} />
        </div>
      </div>
    </Loading>
  );
}

/**
 * Cart and checkout: the real heading, then the very skeleton the page shows while it reads the
 * saved cart, so nothing moves between the two.
 */
export async function CartPageSkeleton({ title, lines }: { title: "shop.cart.title" | "shop.checkout.title"; lines: number }) {
  const t = await getStrings();
  return (
    <section className={`w ${s.page}`}>
      <div className={s.pageHead}>
        <h1 className={s.title}>{t[title]}</h1>
      </div>
      <CartSkeleton label={t["shop.cart.checking"]} lines={lines} />
    </section>
  );
}

/** Order lookup: heading and lead, the form panel and the help panel beside it. */
export async function TrackSkeleton() {
  const t = await getStrings();
  return (
    <Loading className={`w ${s.page}`}>
      <div className={s.pageHead}>
        <p className={s.title}>{t["shop.track.title"]}</p>
        <Sk w="min(520px, 90%)" h={22} />
      </div>
      <div className={s.trackGrid}>
        <div className={s.track}>
          <Sk w={140} />
          <Sk h={52} r={10} />
          <Sk w={180} />
          <Sk h={52} r={10} />
          <Sk w={160} h={52} r={10} />
        </div>
        <div className={s.help}>
          <Sk w={180} h={21} />
          <Sk w="90%" />
          <Sk w="70%" />
        </div>
      </div>
    </Loading>
  );
}

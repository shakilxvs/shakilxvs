import type { CSSProperties, ReactNode } from "react";
import { getStrings } from "@/modules/site/site-queries";
import s from "../shop.module.css";

/** One grey block, sized like the text or control it stands in for. */
function Sk({ w = "100%", h = 16, r, className, style }: { w?: number | string; h?: number | string; r?: number; className?: string; style?: CSSProperties }) {
  return <span className={`${s.sk} ${className ?? ""}`} style={{ width: w, height: h, borderRadius: r, ...style }} />;
}

/**
 * A page streaming in: the same boxes as the real layout, so nothing moves when it arrives. The
 * spoken status is from Admin → Texts ("shop.loading").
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

const Crumbs = () => (
  <div className={s.crumbs}>
    <ol>
      <li>
        <Sk w={150} h={16} style={{ margin: "14px 0" }} />
      </li>
    </ol>
  </div>
);

/** Product page: crumbs, the photo on its plate, and the buy column. */
export function ProductSkeleton() {
  return (
    <Loading className={`w ${s.product}`}>
      <Crumbs />
      <div className={s.productGrid}>
        <div className={s.gallery}>
          <div className={`${s.media} ${s.sk}`} />
        </div>
        <div className={s.info}>
          <div className={s.infoHead}>
            <Sk w={140} h={18} />
            <Sk w="80%" h={52} r={10} />
            <Sk w={110} h={26} />
            <Sk w="95%" />
            <Sk w="70%" />
          </div>
          <div className={s.buy}>
            <Sk w={60} />
            <span style={{ display: "flex", gap: 8 }}>
              <Sk w={56} h={48} r={10} />
              <Sk w={56} h={48} r={10} />
              <Sk w={56} h={48} r={10} />
            </span>
            <Sk w={120} />
            <Sk h={52} r={10} />
          </div>
          <div className={s.deliver}>
            <Sk w={180} h={18} />
            <Sk />
            <Sk w="80%" />
          </div>
        </div>
      </div>
    </Loading>
  );
}

/** Drop page: the head beside its cover, then three cards. */
export function DropSkeleton() {
  return (
    <Loading>
      <div className={`w ${s.dropHead}`}>
        <div className={s.dropCopy}>
          <Crumbs />
          <Sk w={220} h={18} />
          <Sk w="70%" h={64} r={10} />
          <Sk w="90%" />
          <Sk w="60%" />
        </div>
        <div className={s.cover}>
          <span className={`${s.coverPlate} ${s.sk}`} />
        </div>
      </div>
      <div className={`w ${s.gridSec}`}>
        <ul className={s.grid}>
          {[0, 1, 2].map((i) => (
            <li key={i}>
              <span className={s.card}>
                <span className={s.frame}>
                  <span className={`${s.media} ${s.sk}`} style={{ display: "block" }} />
                </span>
                <span className={s.cardBody}>
                  <Sk w="60%" h={22} />
                  <Sk w="40%" />
                </span>
              </span>
            </li>
          ))}
        </ul>
      </div>
    </Loading>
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

import s from "../shop.module.css";

/** A Drop's number set large on a dotted plate, lifted off a lilac base (the cover of a Drop). Decorative. */
export function DropCover({ number, className }: { number: number; className?: string }) {
  return (
    <div className={`${s.cover} ${className ?? ""}`} aria-hidden="true">
      <span className={s.coverPlate}>
        <span className={s.coverNum}>{String(number).padStart(2, "0")}</span>
      </span>
    </div>
  );
}

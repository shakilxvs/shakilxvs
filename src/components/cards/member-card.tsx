import Link from "next/link";
import s from "@/app/(site)/team/team.module.css";
import { CldImage } from "@/components/ui/cld-image";
import { PhotoSlot } from "@/components/ui/placeholders";
import { disciplineName } from "@/modules/people";
import type { Person } from "@/modules/people/types";

/**
 * The photo's width in the team grid (team.module.css): three columns over 1000px, two below,
 * less the card padding. Capped at the 1296px container.
 */
const MEMBER_PHOTO_SIZES = "(max-width: 760px) calc(50vw - 36px), (max-width: 1000px) calc(45vw - 44px), (max-width: 1440px) calc(30vw - 48px), 384px";

/** A team member's card (Team directory, About team): photo, name, role, discipline. */
export function MemberCard({ person: m, photoLabel }: { person: Person; photoLabel: string }) {
  return (
    <Link href={`/team/${m.handle}`} className={`${s.member} lift`}>
      {m.photo ? (
        <CldImage
          path={m.photo.path}
          crop="c_fill,g_face,ar_1:1"
          alt={m.photo.alt}
          width={480}
          height={480}
          sizes={MEMBER_PHOTO_SIZES}
          className={s.memberPhoto}
        />
      ) : (
        <PhotoSlot label={photoLabel} ratio="1 / 1" />
      )}
      <div className={s.memberText}>
        <h3 className="h3" style={{ fontSize: 24 }}>
          {m.name}
        </h3>
        <span style={{ color: "var(--ink2)" }}>{m.role}</span>
        <span className={s.memberTags}>
          <span className="tag">{disciplineName(m.discipline)}</span>
        </span>
      </div>
    </Link>
  );
}

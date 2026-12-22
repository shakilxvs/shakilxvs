import { getSiteSettings } from "@/modules/settings/queries";
import type { Strings } from "@/modules/site/strings";
import s from "../shop.module.css";

/**
 * Beside the tracker form: where the order number is (with its shape), and who to write to when
 * the email is gone (Settings → Contact email). Words from Admin → Texts.
 */
export async function TrackHelp({ t }: { t: Strings }) {
  const { contactEmail } = await getSiteSettings();
  return (
    <aside className={s.help} aria-labelledby="tr-help-h">
      <h2 id="tr-help-h">{t["shop.track.help_title"]}</h2>
      <p>{t["shop.track.help_text"]}</p>
      {contactEmail ? (
        <p>
          {t["shop.track.help_contact"]} <a href={`mailto:${contactEmail}`}>{contactEmail}</a>
        </p>
      ) : null}
    </aside>
  );
}

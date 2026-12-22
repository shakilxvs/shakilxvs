import { Cta, EmailLayout, Facts, P } from "./_components/layout";

export type WorkActivityProps = {
  actorName: string;
  title: string;
  businessName?: string;
  /** Changed fields: [field, before, after]. */
  changes: ReadonlyArray<readonly [string, string, string]>;
  url: string;
};

/** To the owner when a member changes something in Work (the owner's own actions are not emailed). */
export default function WorkActivity({ actorName, title, businessName, changes, url }: WorkActivityProps) {
  return (
    <EmailLayout
      preview={`${actorName}: ${title}`}
      heading={title}
      footerNote="Owner activity alert. Turn these off in Work settings."
    >
      <P>
        {actorName} made a change{businessName ? ` in ${businessName}` : ""}.
      </P>
      {changes.length ? <Facts items={changes.map(([field, before, after]) => [field, `${before || "(empty)"} → ${after || "(empty)"}`] as const)} /> : null}
      <Cta href={url}>Open Work</Cta>
    </EmailLayout>
  );
}

WorkActivity.PreviewProps = {
  actorName: "Rafi",
  title: "Updated task Refresh the winter banners",
  businessName: "Pellishoes",
  changes: [
    ["Deadline", "26 Dec 2026", "28 Dec 2026"],
    ["Priority", "Normal", "High"],
  ],
  url: "https://shakilxvs.com/admin/work",
} satisfies WorkActivityProps;

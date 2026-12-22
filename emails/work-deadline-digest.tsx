import { Cta, Divider, EmailLayout, P, Small } from "./_components/layout";
import { Text } from "@react-email/components";

export type WorkDeadlineDigestProps = {
  daysBefore: number;
  dueDate: string;
  groups: ReadonlyArray<{ businessName: string; tasks: ReadonlyArray<{ title: string; status: string; priority: string }> }>;
  timezone: string;
  url: string;
};

/** Owner digest of open tasks due in 7, 2 or 1 days (sent once per window per day). */
export default function WorkDeadlineDigest({ daysBefore, dueDate, groups, timezone, url }: WorkDeadlineDigestProps) {
  const total = groups.reduce((n, g) => n + g.tasks.length, 0);
  const when = daysBefore === 1 ? "tomorrow" : `in ${daysBefore} days`;
  return (
    <EmailLayout
      preview={`${total} open task${total === 1 ? "" : "s"} due ${when}, on ${dueDate}.`}
      heading={`${daysBefore} day${daysBefore === 1 ? "" : "s"} left`}
      footerNote={`Private owner reminder. Time zone: ${timezone}.`}
    >
      <P>
        {total} open task{total === 1 ? " is" : "s are"} due {when}, on {dueDate}.
      </P>
      {groups.map((g) => (
        <div key={g.businessName}>
          <Text style={{ margin: "0 0 6px", fontWeight: 700, fontSize: "15px" }}>
            {g.businessName} ({g.tasks.length})
          </Text>
          {g.tasks.map((t, i) => (
            <Text key={i} style={{ margin: "0 0 4px", fontSize: "14px", lineHeight: "20px" }}>
              • {t.title} · {t.status} · {t.priority}
            </Text>
          ))}
          <Divider />
        </div>
      ))}
      <Cta href={url}>Open Work</Cta>
      <Small>You can turn deadline reminders off in Work settings.</Small>
    </EmailLayout>
  );
}

WorkDeadlineDigest.PreviewProps = {
  daysBefore: 2,
  dueDate: "24 Dec 2026",
  groups: [
    { businessName: "Pellishoes", tasks: [{ title: "Winter banners", status: "In progress", priority: "High" }] },
    { businessName: "Casabella", tasks: [{ title: "Product photos", status: "To do", priority: "Normal" }] },
  ],
  timezone: "America/New_York",
  url: "https://shakilxvs.com/admin/work",
} satisfies WorkDeadlineDigestProps;

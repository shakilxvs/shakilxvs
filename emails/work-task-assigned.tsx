import { Cta, EmailLayout, Facts, P } from "./_components/layout";

export type WorkTaskAssignedProps = {
  assignerName: string;
  taskTitle: string;
  businessName: string;
  priority: string;
  deadline: string;
  url: string;
};

/** To a person when they are added to a task. */
export default function WorkTaskAssigned(p: WorkTaskAssignedProps) {
  return (
    <EmailLayout preview={`${p.assignerName} added you to ${p.taskTitle}.`} heading={`You're on: ${p.taskTitle}`} footerNote="You're getting this because you use shakilxvs Work.">
      <P>
        {p.assignerName} added you to a task in {p.businessName}.
      </P>
      <Facts
        items={[
          ["Business", p.businessName],
          ["Priority", p.priority],
          ["Deadline", p.deadline],
        ]}
      />
      <Cta href={p.url}>Open the task</Cta>
    </EmailLayout>
  );
}

WorkTaskAssigned.PreviewProps = {
  assignerName: "Shakil",
  taskTitle: "Winter banners",
  businessName: "Pellishoes",
  priority: "High",
  deadline: "28 Dec 2026",
  url: "https://shakilxvs.com/hub/work?task=00000000-0000-4000-8000-000000000000",
} satisfies WorkTaskAssignedProps;

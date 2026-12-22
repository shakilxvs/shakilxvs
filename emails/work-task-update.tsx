import { Cta, EmailLayout, Facts, P, Quote } from "./_components/layout";

export type WorkTaskUpdateProps = {
  businessName: string;
  event: "Task added" | "In progress" | "Task done" | "Task delayed";
  taskTitle: string;
  /** Plain text (the rich description, flattened and shortened). */
  description?: string;
  status: string;
  priority: string;
  deadline: string;
  completionNote?: string;
  url: string;
};

const HEADINGS: Record<WorkTaskUpdateProps["event"], string> = {
  "Task added": "New task added",
  "In progress": "Task in progress",
  "Task done": "Task completed",
  "Task delayed": "Task delayed",
};

/** To a business's notification list when a task is added, started, finished or runs late. */
export default function WorkTaskUpdate(p: WorkTaskUpdateProps) {
  return (
    <EmailLayout
      preview={`${p.businessName}: ${HEADINGS[p.event].toLowerCase()}, ${p.taskTitle}.`}
      heading={`${HEADINGS[p.event]}: ${p.taskTitle}`}
      footerNote={`You're getting this because your address is on the ${p.businessName} notification list.`}
    >
      <P>
        {p.event === "Task delayed"
          ? `This task in ${p.businessName} passed its deadline and isn't done yet.`
          : `An update on a task in ${p.businessName}.`}
      </P>
      <Facts
        items={[
          ["Business", p.businessName],
          ["Status", p.status],
          ["Priority", p.priority],
          ["Deadline", p.deadline],
        ]}
      />
      {p.description ? <Quote>{p.description}</Quote> : null}
      {p.completionNote ? <Quote>{`Completion note: ${p.completionNote}`}</Quote> : null}
      <Cta href={p.url}>Open the task</Cta>
    </EmailLayout>
  );
}

WorkTaskUpdate.PreviewProps = {
  businessName: "Pellishoes",
  event: "Task done",
  taskTitle: "Refresh the winter collection banners",
  description: "Three banner sizes for the home page and the collection page.",
  status: "Done",
  priority: "High",
  deadline: "28 Dec 2026",
  completionNote: "Uploaded to Shopify and scheduled.",
  url: "https://shakilxvs.com/hub/work?task=00000000-0000-4000-8000-000000000000",
} satisfies WorkTaskUpdateProps;

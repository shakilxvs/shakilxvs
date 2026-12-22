import { Cta, EmailLayout, P, Quote } from "./_components/layout";

export type WorkCommentProps = {
  authorName: string;
  taskTitle: string;
  businessName: string;
  comment: string;
  url: string;
};

/** To a task's assignees (not the author) when someone comments. */
export default function WorkComment(p: WorkCommentProps) {
  return (
    <EmailLayout preview={`${p.authorName} on ${p.taskTitle}: ${p.comment.slice(0, 80)}`} heading={`New comment on ${p.taskTitle}`} footerNote="You're getting this because you're on this task.">
      <P>
        {p.authorName} commented on a task in {p.businessName}.
      </P>
      <Quote>{p.comment}</Quote>
      <Cta href={p.url}>Reply in Work</Cta>
    </EmailLayout>
  );
}

WorkComment.PreviewProps = {
  authorName: "Rafi",
  taskTitle: "Winter banners",
  businessName: "Pellishoes",
  comment: "The 1200px version is uploaded. Can you check the colours?",
  url: "https://shakilxvs.com/hub/work?task=00000000-0000-4000-8000-000000000000",
} satisfies WorkCommentProps;

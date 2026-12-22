import Link from "next/link";

type Props = {
  id: string;
  title: string;
  lead?: string;
  action?: { href: string; label: string };
  as?: "h1" | "h2";
};

/** Section header: headline left, one line and one action right (stacks on small screens). */
export function SectionHead({ id, title, lead, action, as: H = "h2" }: Props) {
  return (
    <div className="shd rv">
      <H id={id} className={H === "h1" ? "h1" : "h2"}>
        {title}
      </H>
      {lead || action ? (
        <div>
          {lead ? <p className="lead" style={action ? undefined : { marginBottom: 0 }}>{lead}</p> : null}
          {action ? (
            <Link href={action.href} className="btn bs">
              {action.label}
            </Link>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}

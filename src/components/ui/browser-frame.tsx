import type { ReactNode } from "react";

type Props = {
  url: string;
  children: ReactNode;
  className?: string;
  id?: string;
  role?: string;
  labelledBy?: string;
};

/** Window chrome around a product UI preview. `url` is the bar caption: a real live address (case
 * studies) or a plain caption for an illustration, never a made-up domain. */
export function BrowserFrame({ url, children, className = "", id, role, labelledBy }: Props) {
  return (
    <div className={`fr ${className}`.trim()} id={id} role={role} aria-labelledby={labelledBy}>
      <div className="bar">
        <span className="dot" />
        <span className="dot" />
        <span className="dot" />
        <span className="url">{url}</span>
      </div>
      {children}
    </div>
  );
}

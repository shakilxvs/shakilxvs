import type { ReactNode } from "react";

type Props = {
  url: string;
  children: ReactNode;
  sample?: boolean;
  className?: string;
  id?: string;
  role?: string;
  labelledBy?: string;
};

/** Browser-window chrome around a product UI preview. */
export function BrowserFrame({ url, children, sample = true, className = "", id, role, labelledBy }: Props) {
  return (
    <div className={`fr ${className}`.trim()} id={id} role={role} aria-labelledby={labelledBy}>
      <div className="bar">
        <span className="dot" />
        <span className="dot" />
        <span className="dot" />
        <span className="url">{url}</span>
        {sample ? <span className="tag hide-s">Sample data</span> : null}
      </div>
      {children}
    </div>
  );
}

"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useId } from "react";

type Choice = { id: string; label: string };

/**
 * How a new role starts: blank (the Standard questions), as a copy of another role (its page
 * and application form; never its applicants), or with a form template's questions.
 */
export function StartPicker({
  roles,
  templates,
  copied,
  template,
}: {
  roles: Choice[];
  templates: Choice[];
  copied?: string;
  template?: string;
}) {
  const router = useRouter();
  const id = useId();
  const go = (q: string) =>
    router.replace(q ? `/admin/jobs/new?${q}` : "/admin/jobs/new");
  return (
    <section className="a-card re-start" aria-labelledby={`${id}-h`}>
      <div className="a-card-h">
        <h2 id={`${id}-h`}>Start from</h2>
      </div>
      <div className="a-card-b re-start-b">
        <div className="re-start-row">
          <div className="field">
            <label htmlFor={`${id}-copy`}>Copy a role</label>
            <select
              id={`${id}-copy`}
              className="input"
              value=""
              onChange={(e) => e.target.value && go(`copy=${e.target.value}`)}
            >
              <option value="">
                {roles.length ? "Choose a role…" : "No roles yet"}
              </option>
              {roles.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.label}
                </option>
              ))}
            </select>
          </div>
          <div className="field">
            <label htmlFor={`${id}-tpl`}>Use a form template</label>
            <select
              id={`${id}-tpl`}
              className="input"
              value=""
              onChange={(e) =>
                e.target.value && go(`template=${e.target.value}`)
              }
            >
              <option value="">Choose a template…</option>
              {templates.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.label}
                </option>
              ))}
            </select>
          </div>
        </div>
        <p className="a-hint re-start-now" role="status">
          {copied ? (
            <>
              Copied from “{copied}”: its page and application form. Applicants
              are never copied.{" "}
              <Link href="/admin/jobs/new">Start blank instead</Link>
            </>
          ) : template ? (
            <>
              Questions from the “{template}” template.{" "}
              <Link href="/admin/jobs/new">Start blank instead</Link>
            </>
          ) : (
            "Blank, with the Standard questions. Change them on the Application form tab."
          )}
        </p>
      </div>
    </section>
  );
}

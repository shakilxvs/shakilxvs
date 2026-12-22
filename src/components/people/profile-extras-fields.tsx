"use client";

import { useId, useMemo, useState } from "react";
import type { ExperienceEntry, ProfileProject } from "@/lib/db/schema";
import { TechLogo } from "@/components/tech/stack-strip";
import { findTech, TECH, TECH_CATEGORIES } from "@/modules/tech/registry";
import x from "./profile-extras.module.css";

export type WorkOption = { slug: string; title: string };

type Extras = {
  skills: string[];
  technologies: string[];
  experience: ExperienceEntry[];
  projects: ProfileProject[];
};

type Props = {
  initial: Extras;
  /** Published case studies a project row can point to. */
  work: readonly WorkOption[];
  errors?: Partial<Record<"skills" | "technologies" | "experience" | "projects", string>>;
  /** Hint and error class names of the surrounding form kit (hub or admin). */
  hintClass: string;
  errorClass: string;
};

const EMPTY_ROLE: ExperienceEntry = {
  role: "",
  org: "",
  start: "",
  end: "",
  summary: "",
};
const EMPTY_FREE: ProfileProject = {
  kind: "free",
  title: "",
  url: "",
  year: "",
  summary: "",
};

function move<T>(list: T[], i: number, by: -1 | 1): T[] {
  const j = i + by;
  if (j < 0 || j >= list.length) return list;
  const next = [...list];
  [next[i], next[j]] = [next[j], next[i]];
  return next;
}

function Err({ id, msg, cls }: { id: string; msg?: string; cls: string }) {
  return msg ? (
    <p id={id} className={cls} role="alert">
      {msg}
    </p>
  ) : null;
}

/**
 * Skills, technologies (with logos), experience and projects for a team profile. Used by the
 * member's hub form and the admin person form; sends `skills` (one per line) and `technologies`,
 * `experience`, `projects` as JSON, validated by src/modules/people/profile-extras.ts.
 */
export function ProfileExtrasFields({ initial, work, errors = {}, hintClass, errorClass }: Props) {
  const id = useId();
  const [tech, setTech] = useState<string[]>(initial.technologies);
  const [query, setQuery] = useState("");
  const [roles, setRoles] = useState<ExperienceEntry[]>(initial.experience);
  const [projects, setProjects] = useState<ProfileProject[]>(initial.projects);

  const matches = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return [];
    return TECH.filter((t) => !tech.includes(t.key) && (t.name.toLowerCase().includes(q) || t.aliases?.some((a) => a.toLowerCase().includes(q)))).slice(0, 8);
  }, [query, tech]);

  const setRole = (i: number, k: keyof ExperienceEntry, v: string) => setRoles((r) => r.map((row, j) => (j === i ? { ...row, [k]: v } : row)));
  const setProject = (i: number, next: ProfileProject) => setProjects((p) => p.map((row, j) => (j === i ? next : row)));

  return (
    <div className={x.extras}>
      <label className="field">
        Skills
        <textarea
          className="input"
          name="skills"
          rows={4}
          defaultValue={initial.skills.join("\n")}
          aria-invalid={errors.skills ? true : undefined}
          aria-describedby={`${id}-sk-hint ${id}-sk-err`}
        />
        <span id={`${id}-sk-hint`} className={hintClass}>
          What you&rsquo;re good at, e.g. UI design or API design. One per line, up to 20.
        </span>
        <Err id={`${id}-sk-err`} msg={errors.skills} cls={errorClass} />
      </label>

      <fieldset className={`field ${x.set}`} aria-describedby={`${id}-tc-hint`}>
        <legend>Technologies</legend>
        <input type="hidden" name="technologies" value={JSON.stringify(tech)} />
        <span id={`${id}-tc-hint`} className={hintClass}>
          Tools and languages you use, shown with their logos. Up to 24.
        </span>
        {tech.length ? (
          <ul className={x.chips} aria-label="Chosen technologies">
            {tech.map((k, i) => {
              const t = findTech(k);
              return (
                <li key={k} className={x.chip}>
                  <TechLogo tech={t} size={16} />
                  <span>{t?.name ?? k}</span>
                  <button
                    type="button"
                    className={x.iconBtn}
                    aria-label={`Move ${t?.name ?? k} earlier`}
                    disabled={i === 0}
                    onClick={() => setTech((l) => move(l, i, -1))}
                  >
                    ‹
                  </button>
                  <button type="button" className={x.iconBtn} aria-label={`Remove ${t?.name ?? k}`} onClick={() => setTech((l) => l.filter((y) => y !== k))}>
                    ×
                  </button>
                </li>
              );
            })}
          </ul>
        ) : null}
        {tech.length < 24 ? (
          <div className={x.search}>
            <label className={x.searchLabel} htmlFor={`${id}-tc-q`}>
              Add a technology
            </label>
            <input
              id={`${id}-tc-q`}
              className="input"
              value={query}
              placeholder="Search, e.g. React"
              autoComplete="off"
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  if (matches[0]) {
                    setTech((l) => [...l, matches[0].key]);
                    setQuery("");
                  }
                }
              }}
            />
            {matches.length ? (
              <ul className={x.matches} aria-label="Matching technologies">
                {matches.map((t) => (
                  <li key={t.key}>
                    <button
                      type="button"
                      className={x.match}
                      onClick={() => {
                        setTech((l) => [...l, t.key]);
                        setQuery("");
                      }}
                    >
                      <TechLogo tech={t} size={16} />
                      <span>Add {t.name}</span>
                      <span className={hintClass}>{TECH_CATEGORIES[t.category]}</span>
                    </button>
                  </li>
                ))}
              </ul>
            ) : query.trim() ? (
              <p className={hintClass} role="status">
                Nothing matches. Only technologies with a known name can be added.
              </p>
            ) : null}
          </div>
        ) : null}
        <Err id={`${id}-tc-err`} msg={errors.technologies} cls={errorClass} />
      </fieldset>

      <fieldset className={`field ${x.set}`}>
        <legend>Experience</legend>
        <input type="hidden" name="experience" value={JSON.stringify(roles)} />
        <span className={hintClass}>Your roles, newest first. Leave “Until” empty for the role you&rsquo;re in now.</span>
        {roles.map((r, i) => (
          <div key={i} className={x.row} role="group" aria-label={`Role ${i + 1}`}>
            <div className={x.two}>
              <label className="field">
                Role
                <input className="input" value={r.role} maxLength={80} onChange={(e) => setRole(i, "role", e.target.value)} />
              </label>
              <label className="field">
                Company or team
                <input className="input" value={r.org} maxLength={80} onChange={(e) => setRole(i, "org", e.target.value)} />
              </label>
            </div>
            <div className={x.two}>
              <label className="field">
                From
                <input className="input" type="month" value={r.start} onChange={(e) => setRole(i, "start", e.target.value)} />
              </label>
              <label className="field">
                Until
                <input className="input" type="month" value={r.end} onChange={(e) => setRole(i, "end", e.target.value)} />
              </label>
            </div>
            <label className="field">
              What you did
              <textarea className="input" rows={2} value={r.summary} maxLength={300} onChange={(e) => setRole(i, "summary", e.target.value)} />
            </label>
            <div className={x.rowActions}>
              <button type="button" className="btn bs" disabled={i === 0} onClick={() => setRoles((l) => move(l, i, -1))}>
                Move up
              </button>
              <button type="button" className="btn bs" onClick={() => setRoles((l) => l.filter((_, j) => j !== i))}>
                Remove role
              </button>
            </div>
          </div>
        ))}
        {roles.length < 12 ? (
          <button type="button" className="btn bs" style={{ alignSelf: "flex-start" }} onClick={() => setRoles((l) => [...l, { ...EMPTY_ROLE }])}>
            Add a role
          </button>
        ) : null}
        <Err id={`${id}-ex-err`} msg={errors.experience} cls={errorClass} />
      </fieldset>

      <fieldset className={`field ${x.set}`}>
        <legend>Projects</legend>
        <input type="hidden" name="projects" value={JSON.stringify(projects)} />
        <span className={hintClass}>Studio work you were part of, or your own projects elsewhere. Shown in this order.</span>
        {projects.map((p, i) => (
          <div key={i} className={x.row} role="group" aria-label={`Project ${i + 1}`}>
            <label className="field">
              Type
              <select
                className="input"
                value={p.kind}
                onChange={(e) => setProject(i, e.target.value === "work" ? { kind: "work", slug: work[0]?.slug ?? "" } : { ...EMPTY_FREE })}
              >
                <option value="work" disabled={!work.length}>
                  A shakilxvs project
                </option>
                <option value="free">Something else</option>
              </select>
            </label>
            {p.kind === "work" ? (
              <label className="field">
                Project
                <select className="input" value={p.slug} onChange={(e) => setProject(i, { kind: "work", slug: e.target.value })}>
                  {work.some((w) => w.slug === p.slug) ? null : <option value={p.slug}>{p.slug} (no longer published)</option>}
                  {work.map((w) => (
                    <option key={w.slug} value={w.slug}>
                      {w.title}
                    </option>
                  ))}
                </select>
              </label>
            ) : (
              <>
                <div className={x.two}>
                  <label className="field">
                    Title
                    <input className="input" value={p.title} maxLength={80} onChange={(e) => setProject(i, { ...p, title: e.target.value })} />
                  </label>
                  <label className="field">
                    Year
                    <input
                      className="input"
                      inputMode="numeric"
                      value={p.year}
                      maxLength={4}
                      placeholder="2024"
                      onChange={(e) => setProject(i, { ...p, year: e.target.value })}
                    />
                  </label>
                </div>
                <label className="field">
                  Link
                  <input
                    className="input"
                    type="url"
                    value={p.url}
                    maxLength={500}
                    placeholder="https://"
                    onChange={(e) => setProject(i, { ...p, url: e.target.value })}
                  />
                </label>
                <label className="field">
                  One line about it
                  <input className="input" value={p.summary} maxLength={200} onChange={(e) => setProject(i, { ...p, summary: e.target.value })} />
                </label>
              </>
            )}
            <div className={x.rowActions}>
              <button type="button" className="btn bs" disabled={i === 0} onClick={() => setProjects((l) => move(l, i, -1))}>
                Move up
              </button>
              <button type="button" className="btn bs" onClick={() => setProjects((l) => l.filter((_, j) => j !== i))}>
                Remove project
              </button>
            </div>
          </div>
        ))}
        {projects.length < 12 ? (
          <button
            type="button"
            className="btn bs"
            style={{ alignSelf: "flex-start" }}
            onClick={() => setProjects((l) => [...l, work.length ? { kind: "work", slug: work[0].slug } : { ...EMPTY_FREE }])}
          >
            Add a project
          </button>
        ) : null}
        <Err id={`${id}-pj-err`} msg={errors.projects} cls={errorClass} />
      </fieldset>
    </div>
  );
}

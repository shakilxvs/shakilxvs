import Link from "next/link";
import { env } from "@/env";
import { requireRole } from "@/lib/auth/guard";
import { evaluateAccess } from "@/lib/auth/roles";
import { getDb } from "@/lib/db";
import { editableProfile, getMemberProfile, listAnnouncements, onboarding, profileChecklist, type ChecklistItem } from "@/modules/people/hub";
import { fmtDay } from "@/modules/work/dates";
import { myOpenTasks } from "@/modules/work/queries";
import { loadViewer } from "@/modules/work/service";

const fmt = (d: Date, opts: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat("en-GB", { ...opts, timeZone: "Asia/Dhaka" }).format(d);

function greeting(now: Date) {
  const h = Number(new Intl.DateTimeFormat("en-GB", { hour: "numeric", hourCycle: "h23", timeZone: "Asia/Dhaka" }).format(now));
  return h < 12 ? "Good morning" : h < 18 ? "Good afternoon" : "Good evening";
}

function Check({ done }: { done: boolean }) {
  return (
    <span className="hb-mark" data-done={done} aria-hidden="true">
      {done ? (
        <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3">
          <path d="M5 12l5 5 9-10" />
        </svg>
      ) : null}
    </span>
  );
}

function Checklist({ items, label }: { items: ChecklistItem[]; label: string }) {
  return (
    <ul className="hb-list" aria-label={label}>
      {items.map((i) => (
        <li key={i.label}>
          <Check done={i.done} />
          <span style={{ flex: 1 }}>{i.label}</span>
          <span className="hb-hint">{i.done ? "Done" : "To do"}</span>
        </li>
      ))}
    </ul>
  );
}

export default async function Page() {
  // Pages check again: layouts don't re-run on every client navigation.
  const session = await requireRole("team", "/hub");
  const db = getDb();
  const isOwner = evaluateAccess({ required: "admin", user: session.user, session: session.session, roles: session.roles, adminEmails: env().ADMIN_EMAILS }).ok;
  const viewer = await loadViewer(db, session.user, isOwner);
  const [me, news, tasks] = await Promise.all([
    getMemberProfile(db, session.user.id),
    listAnnouncements(db),
    viewer.isOwner || viewer.active ? myOpenTasks(db, viewer) : Promise.resolve([]),
  ]);
  const now = new Date();
  const draft = me ? editableProfile(me) : null;
  const items = draft ? profileChecklist(draft) : [];
  const pct = items.length ? Math.round((items.filter((i) => i.done).length / items.length) * 100) : 0;
  const steps = onboarding(me);
  const first = (me?.name || session.user.name || "").split(/\s+/)[0];
  const live = me && me.status === "active" && me.approvedAt && me.visibility === "public";
  const state = !me
    ? "No team profile is linked to this account."
    : me.pendingAt
      ? "Your profile is waiting for approval."
      : me.pendingProfile && me.reviewNote
        ? "The owner asked for a few changes to your profile."
        : me.approvedAt
          ? "Edits go live after approval."
          : "Fill in your profile, then send it for approval.";

  return (
    <>
      <div className="hb-head">
        <p className="hb-date">{fmt(now, { weekday: "long", day: "numeric", month: "long" })}</p>
        <h1 className="h2">
          {greeting(now)}
          {first ? `, ${first}` : ""}.
        </h1>
      </div>
      <div className="hb-grid">
        <div className="hb-col">
          <section className="hb-card" aria-labelledby="hb-tasks">
            <div style={{ display: "flex", alignItems: "baseline", justifyContent: "space-between", gap: 12 }}>
              <h2 id="hb-tasks">My tasks</h2>
              <Link href="/hub/work">All tasks</Link>
            </div>
            {tasks.length ? (
              <ul className="hb-list" aria-label="Open tasks assigned to me">
                {tasks.map((t) => (
                  <li key={t.id}>
                    <Link href={`/hub/work?task=${t.id}`} style={{ flex: 1, minWidth: 0, overflowWrap: "anywhere" }}>
                      {t.title}
                    </Link>
                    <span className="hb-hint">
                      {t.business.name}
                      {t.deadline ? ` · ${fmtDay(t.deadline)}` : ""}
                    </span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="hb-hint" style={{ margin: "12px 0 0" }}>
                {viewer.isOwner || viewer.active ? "Nothing assigned to you right now." : "You don't have access to Work yet. Ask the owner to add you."}
              </p>
            )}
          </section>
          <section className="hb-card" aria-labelledby="hb-news">
            <h2 id="hb-news" style={{ marginBottom: 12 }}>
              Announcements
            </h2>
            {news.length ? (
              news.map((n) => (
                <article key={n.id} className="hb-news">
                  <p className="hb-meta">{fmt(n.publishedAt, { day: "numeric", month: "short", year: "numeric" })}</p>
                  <h3>{n.title}</h3>
                  {n.body ? <p>{n.body}</p> : null}
                </article>
              ))
            ) : (
              <p className="hb-hint" style={{ margin: 0 }}>
                No announcements right now.
              </p>
            )}
          </section>
        </div>
        <div className="hb-col">
          <section className="hb-card" aria-labelledby="hb-profile">
            <h2 id="hb-profile">Public profile</h2>
            {draft ? (
              <>
                <div className="hb-ring">
                  <svg width="112" height="112" viewBox="0 0 120 120" fill="none" role="img" aria-label={`Profile ${pct} percent complete`} style={{ flex: "none" }}>
                    <circle cx="60" cy="60" r="48" stroke="var(--bg2)" strokeWidth="12" />
                    <circle
                      cx="60"
                      cy="60"
                      r="48"
                      stroke="var(--accent)"
                      strokeWidth="12"
                      strokeLinecap="round"
                      pathLength={100}
                      strokeDasharray={`${pct} 100`}
                      transform="rotate(-90 60 60)"
                    />
                    <text x="60" y="68" textAnchor="middle" style={{ font: "700 24px var(--font-display, sans-serif)", fill: "var(--ink)" }}>
                      {pct}%
                    </text>
                  </svg>
                  <p>
                    <strong style={{ color: "var(--ink)" }}>shakilxvs.com/team/{draft.handle}</strong>
                    <br />
                    {state}
                  </p>
                </div>
                <Checklist items={items} label="Profile checklist" />
                <div style={{ display: "flex", flexWrap: "wrap", gap: 8, marginTop: 16 }}>
                  <Link className="btn bp" href="/hub/profile" style={{ flex: 1 }}>
                    Edit profile
                  </Link>
                  {live ? (
                    <Link className="btn bs" href={`/team/${me.handle}`}>
                      View live
                    </Link>
                  ) : null}
                </div>
              </>
            ) : (
              <p className="hb-hint" style={{ margin: "12px 0 0" }}>
                {state} Ask the owner to link your profile.
              </p>
            )}
          </section>
          <section className="hb-card" aria-labelledby="hb-onboard">
            <div style={{ display: "flex", alignItems: "baseline", justifyContent: "space-between", gap: 12 }}>
              <h2 id="hb-onboard">Onboarding</h2>
              <span className="tag">
                {steps.filter((s) => s.done).length} of {steps.length} done
              </span>
            </div>
            <Checklist items={steps} label="Onboarding steps" />
          </section>
        </div>
      </div>
    </>
  );
}

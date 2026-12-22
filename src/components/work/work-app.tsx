import Link from "next/link";
import { notFound } from "next/navigation";
import { EmptyState, PageHead } from "@/components/admin/ui";
import { canCreateBusiness, canEditBusiness, type Viewer } from "@/modules/work/access";
import { PRIORITY_LABELS, STATUS_LABELS, WORK_ZONE } from "@/modules/work/constants";
import { attachmentConfig } from "@/modules/work/context";
import { fmtDay } from "@/lib/format";
import { todayIn } from "@/modules/work/dates";
import { SORT_LABELS, SORT_MODES, smartSortTasks, type SortMode } from "@/modules/work/ordering";
import { getTaskDetail, loadWorkspace, type Workspace, type WsTask } from "@/modules/work/queries";
import { TASK_PRIORITIES, type TaskPriority } from "@/modules/work/schema";
import type { WorkActor } from "@/modules/work/service";
import { websiteHost } from "@/modules/work/text";
import {
  QUICK_FILTERS,
  QUICK_LABELS,
  RANGES,
  RANGE_LABELS,
  applyQuickFilter,
  calendarCategoryOptions,
  calendarGrid,
  dayStatusCounts,
  filterByRange,
  filterCalendarTasks,
  isOverdue,
  monthLabel,
  monthSummary,
  overviewMetrics,
  shiftMonth,
  type QuickFilter,
  type Range,
} from "@/modules/work/views";
import { Avatar, PriorityPill, Seg, Tabs, workHref, type Params } from "./bits";
import { BusinessesView, CategoriesView } from "./manage";
import { ActivityView, SettingsView, TeamView } from "./owner";
import { TaskForm } from "./task-form";
import { TaskPanel } from "./task-panel";
import "@/app/admin/admin.css";
import "./work.css";

/**
 * The Work app, rendered by /hub/work (members) and /admin/work (the owner). State lives in
 * the URL (view, business, task, filters), so every screen is a link and works without JS.
 */

export type SearchParams = Record<string, string | string[] | undefined>;
const one = (v: string | string[] | undefined) => ((Array.isArray(v) ? v[0] : v) ?? "").slice(0, 200);
const VIEWS = ["overview", "calendar", "businesses", "categories", "team", "activity", "settings"] as const;
type View = (typeof VIEWS)[number];
const OWNER_VIEWS: View[] = ["team", "activity", "settings"];

export async function WorkApp({ actor, area, searchParams }: { actor: WorkActor; area: "hub" | "admin"; searchParams: SearchParams }) {
  const base = area === "admin" ? "/admin/work" : "/hub/work";
  const v = actor.viewer;
  const raw = Object.fromEntries(Object.entries(searchParams).map(([k, x]) => [k, one(x)])) as Params;
  const view: View = VIEWS.includes(raw.view as View) ? (raw.view as View) : "overview";
  if (OWNER_VIEWS.includes(view) && !v.isOwner) notFound();
  const today = todayIn(WORK_ZONE);

  const tabs = [
    { key: "overview", label: "Tasks", href: base },
    { key: "calendar", label: "Calendar", href: workHref(base, { view: "calendar" }) },
    { key: "businesses", label: "Businesses", href: workHref(base, { view: "businesses" }) },
    ...(v.isOwner
      ? [
          { key: "team", label: "Team access", href: workHref(base, { view: "team" }) },
          { key: "activity", label: "Activity", href: workHref(base, { view: "activity" }) },
          { key: "settings", label: "Notifications", href: workHref(base, { view: "settings" }) },
        ]
      : []),
  ];
  const current = view === "categories" ? "businesses" : view;

  let body: React.ReactNode;
  if (view === "team") body = <TeamView actor={actor} base={base} />;
  else if (view === "activity") body = <ActivityView actor={actor} base={base} params={raw} />;
  else if (view === "settings") body = <SettingsView actor={actor} />;
  else {
    const ws = await loadWorkspace(actor.db, v, { includeArchived: view === "businesses" || v.isOwner });
    if (view === "businesses") body = <BusinessesView actor={actor} ws={ws} base={base} params={raw} />;
    else if (view === "categories") body = <CategoriesView actor={actor} ws={ws} base={base} params={raw} />;
    else body = await TasksArea({ actor, ws, base, area, params: raw, today, calendar: view === "calendar" });
  }

  return (
    <>
      <PageHead title="Tasks" lead={v.isOwner ? "Every business, task and member. Members work from the team hub." : `Signed in as ${v.name}.`} />
      <Tabs items={tabs} current={current} />
      {body}
    </>
  );
}

// ------------------------------------------------------------------ list + calendar

async function TasksArea({
  actor,
  ws,
  base,
  area,
  params,
  today,
  calendar,
}: {
  actor: WorkActor;
  ws: Workspace;
  base: string;
  area: "hub" | "admin";
  params: Params;
  today: string;
  calendar: boolean;
}) {
  const v = actor.viewer;
  const live = ws.businesses.filter((b) => !b.archivedAt);
  const biz = live.find((b) => b.id === params.business) ?? null;
  const keep: Params = calendar
    ? { view: "calendar", month: params.month, business: params.business, cat: params.cat, status: params.status, priority: params.priority }
    : { business: biz?.id ?? "", range: params.range, from: params.from, to: params.to, q: params.q, filter: params.filter, priority: params.priority, sort: params.sort, cat: params.cat };
  const here = (extra: Params) => workHref(base, { ...keep, ...extra });

  // Side panel: a task, the new-task form or the edit form.
  let panel: React.ReactNode = null;
  if (params.new === "1" && live.some((b) => b.access !== "read")) {
    panel = (
      <aside className="a-card w-panel" aria-label="New task">
        <div className="a-card-h">
          <h2 style={{ fontSize: 18 }}>New task</h2>
          <Link className="a-icon-btn" href={here({})} aria-label="Close">
            ✕
          </Link>
        </div>
        <div className="a-card-b">
          <TaskForm area={area} businesses={live} categories={ws.categories} defaultBusinessId={biz?.id} showNotes cancelHref={here({})} today={today} />
        </div>
      </aside>
    );
  } else if (params.task) {
    const d = await getTaskDetail(actor.db, v, params.task);
    if (!d) {
      panel = (
        <aside className="a-card w-panel">
          <div className="a-card-b">
            <p className="a-banner" data-tone="error" style={{ margin: 0 }}>
              That task no longer exists, or you don&apos;t have access to it.
            </p>
          </div>
        </aside>
      );
    } else if (params.edit === "1" && d.business.access !== "read" && !d.business.archivedAt) {
      panel = (
        <aside className="a-card w-panel" aria-label="Edit task">
          <div className="a-card-h">
            <h2 style={{ fontSize: 18 }}>Edit task</h2>
            <Link className="a-icon-btn" href={here({ task: d.task.id })} aria-label="Close">
              ✕
            </Link>
          </div>
          <div className="a-card-b">
            <TaskForm area={area} businesses={live} categories={ws.categories} task={d.task} showNotes={d.showNotes} cancelHref={here({ task: d.task.id })} today={today} />
          </div>
        </aside>
      );
    } else {
      panel = <TaskPanel d={d} viewer={v} closeHref={here({})} editHref={here({ task: d.task.id, edit: "1" })} today={today} uploads={attachmentConfig() !== null} />;
    }
  }

  const main = calendar ? (
    <CalendarView ws={ws} params={params} today={today} here={here} />
  ) : (
    <ListView ws={ws} viewer={v} biz={biz} params={params} today={today} here={here} base={base} />
  );

  return (
    <>
      {live.length === 0 ? (
        <EmptyState href={canCreateBusiness(v) ? workHref(base, { view: "businesses" }) : undefined} cta="Add a business">
          {v.isOwner || canCreateBusiness(v) ? "No businesses yet. Add one to start tracking tasks." : "You haven't been given access to any business yet. Ask the owner."}
        </EmptyState>
      ) : (
        <div className="w-split" data-open={panel ? "true" : "false"}>
          <div style={{ minWidth: 0 }}>{main}</div>
          {panel}
        </div>
      )}
    </>
  );
}

function ListView({ ws, viewer, biz, params, today, here, base }: { ws: Workspace; viewer: Viewer; biz: Workspace["businesses"][number] | null; params: Params; today: string; here: (p: Params) => string; base: string }) {
  const range: Range = RANGES.includes(params.range as Range) ? (params.range as Range) : "all";
  const filter: QuickFilter = QUICK_FILTERS.includes(params.filter as QuickFilter) ? (params.filter as QuickFilter) : "all";
  const priority = TASK_PRIORITIES.includes(params.priority as TaskPriority) ? (params.priority as TaskPriority) : "all";
  const sort: SortMode = SORT_MODES.includes(params.sort as SortMode) ? (params.sort as SortMode) : "deadline";
  const q = (params.q ?? "").trim().toLowerCase();
  const live = ws.businesses.filter((b) => !b.archivedAt);
  const names = new Map(live.map((b) => [b.id, b.name]));
  const cats = new Map(ws.categories.map((c) => [c.id, c]));

  let scoped = ws.tasks.filter((t) => names.has(t.businessId) && (!biz || t.businessId === biz.id));
  if (biz && params.cat) scoped = scoped.filter((t) => (params.cat === "none" ? !t.categoryId : t.categoryId === params.cat));
  if (q) scoped = scoped.filter((t) => t.title.toLowerCase().includes(q) || t.descriptionPreview.toLowerCase().includes(q));
  const dated = filterByRange(scoped, { range, today, customFrom: params.from, customTo: params.to });
  const m = overviewMetrics(dated, today);
  const shown = smartSortTasks(applyQuickFilter(dated, filter, priority, today), today, sort);
  const canAdd = live.some((b) => b.access !== "read");

  const stat = (label: string, value: number | string, f?: QuickFilter) => (
    <div className="w-stat" key={label}>
      <dt>{f ? <Link href={here({ filter: f === "all" ? "" : f, task: "" })}>{label}</Link> : label}</dt>
      <dd>{value}</dd>
    </div>
  );

  return (
    <>
      {!biz ? (
        <div className="w-biz" role="list" aria-label="Businesses">
          {live.map((b) => {
            const ts = ws.tasks.filter((t) => t.businessId === b.id);
            const done = ts.filter((t) => t.status === "done").length;
            const late = ts.filter((t) => isOverdue(t, today)).length;
            const pct = ts.length ? Math.round((done / ts.length) * 100) : 0;
            return (
              <Link key={b.id} role="listitem" className="w-biz-card" href={workHref(base, { business: b.id })}>
                <span className="w-biz-top">
                  <span className="w-fav" aria-hidden="true">
                    {b.name[0]?.toUpperCase()}
                  </span>
                  <strong>{b.name}</strong>
                </span>
                <span className="w-meta">
                  <span>{ts.length - done} open</span>
                  {late ? <span className="w-late">{late} delayed</span> : null}
                  {b.access === "read" ? <span>Read-only</span> : null}
                </span>
                <span className="w-bar" role="progressbar" aria-label={`${b.name} progress`} aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100}>
                  <span style={{ width: `${pct}%` }} />
                </span>
              </Link>
            );
          })}
        </div>
      ) : (
        <div className="a-card" style={{ marginBottom: 16 }}>
          <div className="a-card-b" style={{ display: "flex", flexWrap: "wrap", gap: 12, alignItems: "center", justifyContent: "space-between" }}>
            <div>
              <Link href={base} className="a-hint">
                ← All businesses
              </Link>
              <h2 style={{ margin: "4px 0 0", fontSize: 22 }}>{biz.name}</h2>
              <div className="w-meta">
                {biz.websiteUrl ? (
                  <a href={biz.websiteUrl} target="_blank" rel="noopener noreferrer">
                    {websiteHost(biz.websiteUrl)}
                  </a>
                ) : null}
                <span>{biz.emailNotifications ? `Emails ${biz.notificationEmails.length} address${biz.notificationEmails.length === 1 ? "" : "es"}` : "Email updates off"}</span>
                {biz.access === "read" ? <span>Read-only</span> : null}
              </div>
            </div>
            <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
              <Link className="btn bs a-btn" href={workHref(base, { view: "categories", business: biz.id })}>
                Categories
              </Link>
              {canEditBusiness(viewer, biz) ? (
                <Link className="btn bs a-btn" href={workHref(base, { view: "businesses", edit: biz.id })}>
                  Edit business
                </Link>
              ) : null}
            </div>
          </div>
        </div>
      )}

      <dl className="w-stats" aria-label="Summary">
        {stat("Total", m.total, "all")}
        {stat("To do", m.open, "open")}
        {stat("In progress", m.inProgress, "in_progress")}
        {stat("Done", m.completed, "completed")}
        {stat("Urgent", m.urgent, "urgent")}
        {stat("Delayed", m.delayed, "delayed")}
        {stat("Progress", `${m.progress}%`)}
      </dl>

      <div className="a-filters">
        <Seg label="Filter tasks" items={QUICK_FILTERS.map((f) => ({ key: f, label: QUICK_LABELS[f], href: here({ filter: f === "all" ? "" : f, task: "" }), current: filter === f }))} />
      </div>
      <form className="a-filters" action={base} role="search" aria-label="Task filters">
        {biz ? <input type="hidden" name="business" value={biz.id} /> : null}
        {filter !== "all" ? <input type="hidden" name="filter" value={filter} /> : null}
        <input className="input" type="search" name="q" defaultValue={params.q} placeholder="Search tasks" aria-label="Search tasks" maxLength={80} style={{ flex: "1 1 200px" }} />
        <select className="input" name="range" defaultValue={range} aria-label="Date range">
          {RANGES.map((r) => (
            <option key={r} value={r}>
              {RANGE_LABELS[r]}
            </option>
          ))}
        </select>
        <input className="input" type="date" name="from" defaultValue={params.from} aria-label="Custom range from" />
        <input className="input" type="date" name="to" defaultValue={params.to} aria-label="Custom range to" />
        <select className="input" name="priority" defaultValue={priority} aria-label="Priority">
          <option value="all">Any priority</option>
          {TASK_PRIORITIES.map((p) => (
            <option key={p} value={p}>
              {PRIORITY_LABELS[p]}
            </option>
          ))}
        </select>
        {biz ? (
          <select className="input" name="cat" defaultValue={params.cat ?? ""} aria-label="Category">
            <option value="">Any category</option>
            <option value="none">No category</option>
            {ws.categories
              .filter((c) => c.businessId === biz.id)
              .map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
          </select>
        ) : null}
        <select className="input" name="sort" defaultValue={sort} aria-label="Sort">
          {SORT_MODES.map((s) => (
            <option key={s} value={s}>
              {SORT_LABELS[s]}
            </option>
          ))}
        </select>
        <button type="submit" className="btn bs a-btn">
          Apply
        </button>
        {canAdd ? (
          <Link className="btn bp a-btn" href={here({ new: "1", task: "" })}>
            New task
          </Link>
        ) : null}
      </form>

      <section className="a-card" aria-label="Tasks">
        {shown.length ? (
          <ul className="w-list">
            {shown.map((t) => (
              <TaskRow key={t.id} t={t} today={today} href={here({ task: t.id })} current={params.task === t.id} business={biz ? null : (names.get(t.businessId) ?? "")} category={t.categoryId ? (cats.get(t.categoryId)?.name ?? null) : null} ws={ws} />
            ))}
          </ul>
        ) : (
          <div className="a-card-b">
            <p className="a-hint" style={{ margin: 0 }}>
              No tasks match. {filter !== "all" || range !== "all" || q ? <Link href={biz ? workHref(base, { business: biz.id }) : base}>Clear filters</Link> : null}
            </p>
          </div>
        )}
      </section>
    </>
  );
}

function TaskRow({ t, today, href, current, business, category, ws }: { t: WsTask; today: string; href: string; current: boolean; business: string | null; category: string | null; ws: Workspace }) {
  const late = isOverdue(t, today);
  return (
    <li className="w-task" aria-current={current ? "true" : undefined}>
      <span className="w-dot" data-s={t.status} data-late={late ? "true" : undefined} title={late ? "Delayed" : STATUS_LABELS[t.status]} />
      <div style={{ minWidth: 0 }}>
        <Link className="w-title" href={href}>
          {t.title}
        </Link>
        <div className="w-meta">
          {business ? <span>{business}</span> : null}
          {category ? <span>{category}</span> : null}
          <span>{late ? <span className="w-late">Delayed</span> : STATUS_LABELS[t.status]}</span>
          {t.comments ? <span>{t.comments} comment{t.comments === 1 ? "" : "s"}</span> : null}
          {t.attachments ? <span>{t.attachments} file{t.attachments === 1 ? "" : "s"}</span> : null}
        </div>
        {t.descriptionPreview ? <p>{t.descriptionPreview.slice(0, 140)}</p> : null}
      </div>
      <div className="w-right">
        <PriorityPill priority={t.priority} />
        <span className={late ? "w-late" : undefined}>{t.deadline ? fmtDay(t.deadline) : "No deadline"}</span>
        {t.assignees.length ? (
          <span className="w-people">
            {t.assignees.slice(0, 3).map((id) => {
              const p = ws.people.get(id);
              return p ? <Avatar key={id} name={p.name || p.email} /> : null;
            })}
          </span>
        ) : null}
      </div>
    </li>
  );
}

const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

function CalendarView({ ws, params, today, here }: { ws: Workspace; params: Params; today: string; here: (p: Params) => string }) {
  const month = /^\d{4}-\d{2}$/.test(params.month ?? "") ? params.month : today.slice(0, 7);
  const catGroups = calendarCategoryOptions(ws.categories, params.business);
  const cat = catGroups.find((g) => g.key === params.cat);
  const tasks = filterCalendarTasks(ws.tasks, ws.businesses, { businessId: params.business || undefined, categoryIds: cat?.ids, status: params.status || undefined, priority: params.priority || undefined }, today);
  const grid = calendarGrid(month);
  const counts = dayStatusCounts(tasks, today);
  const sum = monthSummary(tasks, month);
  const byDay = new Map<string, WsTask[]>();
  for (const t of tasks) {
    const d = t.deadline!.slice(0, 10);
    byDay.set(d, [...(byDay.get(d) ?? []), t]);
  }
  const live = ws.businesses.filter((b) => !b.archivedAt);
  return (
    <>
      <div className="a-filters" style={{ justifyContent: "space-between" }}>
        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
          <Link className="btn bs a-btn" href={here({ month: shiftMonth(month, -1), task: "" })} aria-label="Previous month">
            ←
          </Link>
          <h2 style={{ margin: 0, fontSize: 20, minWidth: 170, textAlign: "center" }}>{monthLabel(month)}</h2>
          <Link className="btn bs a-btn" href={here({ month: shiftMonth(month, 1), task: "" })} aria-label="Next month">
            →
          </Link>
          <Link className="btn bs a-btn" href={here({ month: today.slice(0, 7), task: "" })}>
            Today
          </Link>
        </div>
        <form className="a-filters" style={{ margin: 0 }} action="" aria-label="Calendar filters">
          <input type="hidden" name="view" value="calendar" />
          <input type="hidden" name="month" value={month} />
          <select className="input" name="business" defaultValue={params.business ?? ""} aria-label="Business">
            <option value="">All businesses</option>
            {live.map((b) => (
              <option key={b.id} value={b.id}>
                {b.name}
              </option>
            ))}
          </select>
          <select className="input" name="cat" defaultValue={params.cat ?? ""} aria-label="Category">
            <option value="">All categories</option>
            {catGroups.map((g) => (
              <option key={g.key} value={g.key}>
                {g.name}
                {g.businessCount > 1 ? ` (${g.businessCount})` : ""}
              </option>
            ))}
          </select>
          <select className="input" name="status" defaultValue={params.status ?? ""} aria-label="Status">
            <option value="">Any status</option>
            <option value="open">Open</option>
            <option value="todo">To do</option>
            <option value="in_progress">In progress</option>
            <option value="done">Done</option>
            <option value="overdue">Delayed</option>
          </select>
          <select className="input" name="priority" defaultValue={params.priority ?? ""} aria-label="Priority">
            <option value="">Any priority</option>
            {TASK_PRIORITIES.map((p) => (
              <option key={p} value={p}>
                {PRIORITY_LABELS[p]}
              </option>
            ))}
          </select>
          <button type="submit" className="btn bs a-btn">
            Apply
          </button>
        </form>
      </div>
      <p className="w-meta" style={{ margin: "0 0 12px" }}>
        <span>{sum.taskCount} tasks due</span>
        <span>{sum.busyDays} busy days</span>
        <span>{sum.freeDays} free days</span>
        {sum.busiestDate ? (
          <span>
            Busiest: {fmtDay(sum.busiestDate)} ({sum.busiestCount})
          </span>
        ) : null}
      </p>
      <div className="w-cal" role="grid" aria-label={`Deadlines in ${monthLabel(month)}`}>
        {WEEKDAYS.map((d) => (
          <div key={d} className="w-cal-h" role="columnheader">
            {d}
          </div>
        ))}
        {grid.map((day) => {
          const list = smartSortTasks(byDay.get(day) ?? [], today, "priority_high");
          const c = counts[day];
          return (
            <div key={day} className="w-day" role="gridcell" data-out={day.slice(0, 7) !== month ? "true" : undefined} data-today={day === today ? "true" : undefined} aria-label={`${fmtDay(day)}: ${c?.total ?? 0} tasks`}>
              <span className="w-dnum">{Number(day.slice(8))}</span>
              {c ? (
                <span className="w-counts">
                  {c.delayed ? <span className="w-late">{c.delayed} late</span> : null}
                  {c.inProgress ? <span>{c.inProgress} doing</span> : null}
                  {c.todo ? <span>{c.todo} to do</span> : null}
                  {c.done ? <span>{c.done} done</span> : null}
                </span>
              ) : null}
              {list.slice(0, 4).map((t) => (
                <Link key={t.id} href={here({ task: t.id })} data-s={t.status} data-late={isOverdue(t, today) ? "true" : undefined} title={t.title}>
                  {t.title}
                </Link>
              ))}
              {list.length > 4 ? <span className="a-hint">+{list.length - 4} more</span> : null}
            </div>
          );
        })}
      </div>
    </>
  );
}

import "server-only";
import { and, count, desc, eq, isNull, ne, sql } from "drizzle-orm";
import type { Db } from "@/lib/db";
import { auditLog, inquiries, jobs, logPosts, people, posts, projects, services, users } from "@/lib/db/schema";

export type DashboardData = Awaited<ReturnType<typeof loadDashboard>>;

/** Everything the overview page shows, in one round of parallel queries. */
export async function loadDashboard(db: Db) {
  const published = (t: typeof services | typeof projects | typeof posts | typeof logPosts) =>
    db
      .select({
        published: sql<number>`count(*) filter (where ${t.status} = 'published')`,
        draft: sql<number>`count(*) filter (where ${t.status} = 'draft')`,
      })
      .from(t);

  const [svc, work, ins, log, team, openJobs, newInq, openInq, recentInq, activity] = await Promise.all([
    published(services),
    published(projects),
    published(posts),
    published(logPosts),
    db.select({ n: count() }).from(people).where(and(eq(people.status, "active"), ne(people.visibility, "hidden"))),
    db.select({ n: count() }).from(jobs).where(eq(jobs.status, "published")),
    db.select({ n: count() }).from(inquiries).where(and(eq(inquiries.status, "new"), isNull(inquiries.archivedAt))),
    db
      .select({ n: count() })
      .from(inquiries)
      .where(and(sql`${inquiries.status} in ('new','contacted','proposal')`, isNull(inquiries.archivedAt))),
    db
      .select({
        id: inquiries.id,
        ref: inquiries.ref,
        name: inquiries.name,
        company: inquiries.company,
        type: inquiries.type,
        status: inquiries.status,
        createdAt: inquiries.createdAt,
      })
      .from(inquiries)
      .where(isNull(inquiries.archivedAt))
      .orderBy(desc(inquiries.createdAt))
      .limit(6),
    db
      .select({
        id: auditLog.id,
        action: auditLog.action,
        entity: auditLog.entity,
        entityId: auditLog.entityId,
        createdAt: auditLog.createdAt,
        email: users.email,
      })
      .from(auditLog)
      .leftJoin(users, eq(users.id, auditLog.actorId))
      .orderBy(desc(auditLog.createdAt))
      .limit(10),
  ]);

  const n = (v: unknown) => Number(v ?? 0);
  const sum = (rows: { published: number; draft: number }[]) => ({ published: n(rows[0]?.published), draft: n(rows[0]?.draft) });
  const content = { services: sum(svc), projects: sum(work), posts: sum(ins), log: sum(log) };
  return {
    content,
    published: Object.values(content).reduce((a, c) => a + c.published, 0),
    drafts: Object.values(content).reduce((a, c) => a + c.draft, 0),
    team: n(team[0]?.n),
    openJobs: n(openJobs[0]?.n),
    newInquiries: n(newInq[0]?.n),
    openInquiries: n(openInq[0]?.n),
    recentInquiries: recentInq,
    activity,
  };
}

/** Turns an audit action like `service.publish` into words for the activity list. */
export function describeAction(action: string): string {
  if (action === "role.grant") return "Granted the admin role";
  if (action === "role.revoke") return "Removed a role";
  if (action === "shop.open") return "Opened the shop";
  if (action === "shop.close") return "Closed the shop";
  if (action === "shop.settings") return "Edited the shop settings";
  if (action === "shop.sign") return "Signed a private upload";
  if (action === "order.paid") return "Marked an order paid";
  if (action === "order.export") return "Exported orders";
  if (action === "assistant.settings") return "Edited the assistant settings";
  if (action === "assistant.text") return "Edited the assistant text";
  if (action === "assistant.text_reset") return "Reset the assistant text";
  if (action === "assistant.conversation_delete") return "Deleted an assistant conversation";
  if (action === "assistant.conversation_delete_all") return "Deleted all assistant conversations";
  const [entity = "", verb = ""] = action.split(".");
  const noun: Record<string, string> = {
    service: "service",
    project: "case study",
    post: "insight",
    log: "LogBook post",
    person: "team member",
    job: "job",
    inquiry: "inquiry",
    media: "media item",
    settings: "site settings",
    auth: "sign-in",
    product: "product",
    drop: "Drop",
    order: "order",
  };
  const verbs: Record<string, string> = {
    create: "Created",
    update: "Edited",
    save: "Saved",
    publish: "Published",
    unpublish: "Unpublished",
    archive: "Archived",
    restore: "Restored",
    reorder: "Reordered",
    add_url: "Added",
    status: "Moved",
    note: "Added a note to",
    upload: "Uploaded",
    sign: "Signed an upload for",
    remove: "Removed",
  };
  const v = verbs[verb];
  const thing = noun[entity] ?? entity;
  return v ? `${v} ${thing === "site settings" ? "the site settings" : `a ${thing}`}` : action;
}

/** Admin URL for an audit row's entity, when it has a page. */
export function entityHref(entity: string | null, id: string | null): string | null {
  if (!entity || !id) return null;
  const base: Record<string, string> = {
    service: "/admin/services",
    project: "/admin/projects",
    post: "/admin/posts",
    log: "/admin/log",
    person: "/admin/people",
    job: "/admin/jobs",
    inquiry: "/admin/inquiries",
    product: "/admin/shop/products",
    drop: "/admin/shop/drops",
    order: "/admin/shop/orders",
  };
  if (entity === "shop") return "/admin/shop";
  if (id === "-") return null;
  return base[entity] ? `${base[entity]}/${id}` : entity === "settings" ? "/admin/settings" : null;
}

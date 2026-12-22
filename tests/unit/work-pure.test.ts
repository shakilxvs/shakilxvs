import { describe, expect, it } from "vitest";
import type { workBusinesses, workTasks } from "@/lib/db/schema";
import { canCreateBusiness, canEditBusiness, canManageWorkspace, canRemoveComment, canSeeBusiness, canWriteBusiness, permissionFor, type Viewer } from "@/modules/work/access";
import { AttachmentError, checkFileClaim, magicMatches, signUpload, taskPrefix, attachmentKind, fmtBytes } from "@/modules/work/attachments";
import { signCron, verifyCron } from "@/modules/work/cron";
import { addDays, daysBetween, isValidZone, todayIn, zonedParts } from "@/modules/work/dates";
import { assignedEmails, businessTaskEmails, changeRows, commentEmails, ownerActivityEmail, taskLink } from "@/modules/work/notify";
import { moveInOrder, nudge, smartSortTasks, type SortableTask } from "@/modules/work/ordering";
import { digestWindow, runKey } from "@/modules/work/reminders";
import { descriptionToText, normalizeWebsite, parseEmailList, sanitizeDescription } from "@/modules/work/text";
import { applyQuickFilter, calendarGrid, filterByRange, overviewMetrics, shiftMonth } from "@/modules/work/views";

const viewer = (over: Partial<Viewer> = {}): Viewer => ({ userId: "u1", name: "Alice", email: "a@example.com", isOwner: false, active: true, permissions: new Map(), ...over });
const biz = (over: Partial<{ id: string; createdBy: string | null; archivedAt: Date | null }> = {}) => ({ id: "b1", createdBy: null, archivedAt: null, ...over });

describe("access rules", () => {
  const reader = viewer({ permissions: new Map([["b1", "read"]]) });
  const writer = viewer({ permissions: new Map([["b1", "write"]]) });
  const owner = viewer({ isOwner: true });

  it("owner sees and writes everything except archived (read-only for all)", () => {
    expect(canSeeBusiness(owner, biz())).toBe(true);
    expect(canWriteBusiness(owner, biz())).toBe(true);
    expect(canSeeBusiness(owner, biz({ archivedAt: new Date() }))).toBe(true);
    expect(canWriteBusiness(owner, biz({ archivedAt: new Date() }))).toBe(false);
    expect(canEditBusiness(owner, biz({ archivedAt: new Date() }))).toBe(true);
    expect(canManageWorkspace(owner)).toBe(true);
  });

  it("members see only assigned or own businesses; read vs write", () => {
    expect(canSeeBusiness(viewer(), biz())).toBe(false);
    expect(canSeeBusiness(reader, biz())).toBe(true);
    expect(canWriteBusiness(reader, biz())).toBe(false);
    expect(canWriteBusiness(writer, biz())).toBe(true);
    expect(permissionFor(reader, biz())).toBe("read");
    expect(permissionFor(writer, biz())).toBe("write");
    expect(permissionFor(viewer(), biz())).toBeNull();
    expect(canManageWorkspace(writer)).toBe(false);
  });

  it("a member-created business is private to its creator (and the owner)", () => {
    const mine = biz({ id: "b9", createdBy: "u1" });
    expect(canSeeBusiness(viewer(), mine)).toBe(true);
    expect(canWriteBusiness(viewer(), mine)).toBe(true);
    expect(canEditBusiness(viewer(), mine)).toBe(true);
    expect(canSeeBusiness(viewer({ userId: "u2" }), mine)).toBe(false);
    expect(canEditBusiness(writer, biz())).toBe(false);
  });

  it("archived businesses are hidden from members; disabled members see nothing", () => {
    expect(canSeeBusiness(writer, biz({ archivedAt: new Date() }))).toBe(false);
    expect(canSeeBusiness(viewer({ active: false, permissions: new Map([["b1", "write"]]) }), biz())).toBe(false);
  });

  it("create business needs a write assignment; comments removable by author or owner", () => {
    expect(canCreateBusiness(reader)).toBe(false);
    expect(canCreateBusiness(writer)).toBe(true);
    expect(canRemoveComment(writer, "u1")).toBe(true);
    expect(canRemoveComment(writer, "u2")).toBe(false);
    expect(canRemoveComment(owner, "u2")).toBe(true);
    expect(canRemoveComment(writer, null)).toBe(false);
  });
});

describe("ordering", () => {
  type Row = SortableTask & { id: string };
  const t = (id: string, over: Partial<Row> = {}): Row => ({ id, title: id, status: "todo", priority: "normal", deadline: null, createdAt: "2026-12-01", updatedAt: "2026-12-01", ...over });
  const today = "2026-12-22";

  it("smart order: overdue, today, upcoming non-low, other dated, undated, done", () => {
    const list = [
      t("done", { status: "done", deadline: "2026-12-01" }),
      t("undated"),
      t("low-later", { priority: "low", deadline: "2026-12-30" }),
      t("later-urgent", { priority: "urgent", deadline: "2027-01-10" }),
      t("today", { deadline: today }),
      t("overdue", { deadline: "2026-12-20" }),
    ];
    expect(smartSortTasks(list, today).map((x) => x.id)).toEqual(["overdue", "today", "later-urgent", "low-later", "undated", "done"]);
    expect(list[0].id).toBe("done");
  });

  it("manual modes and reorder helpers", () => {
    const list = [t("b"), t("a"), t("c")];
    expect(smartSortTasks(list, today, "title_az").map((x) => x.id)).toEqual(["a", "b", "c"]);
    expect(moveInOrder(list, "c", "b").map((x) => x.id)).toEqual(["c", "b", "a"]);
    expect(nudge(list, "a", -1).map((x) => x.id)).toEqual(["a", "b", "c"]);
    expect(nudge(list, "b", -1).map((x) => x.id)).toEqual(["b", "a", "c"]);
  });
});

describe("views", () => {
  const today = "2026-12-22";
  const tasks = [
    { id: "1", status: "todo", priority: "normal", deadline: "2026-12-20", businessId: "b", categoryId: null },
    { id: "2", status: "in_progress", priority: "urgent", deadline: "2026-12-28", businessId: "b", categoryId: null },
    { id: "3", status: "done", priority: "low", deadline: "2026-12-10", businessId: "b", categoryId: null },
  ] as never[];

  it("metrics and quick filters", () => {
    expect(overviewMetrics(tasks, today)).toMatchObject({ total: 3, open: 1, inProgress: 1, completed: 1, delayed: 1, progress: 33 });
    expect(applyQuickFilter(tasks, "delayed", "all", today).map((x: { id: string }) => x.id)).toEqual(["1"]);
    expect(applyQuickFilter(tasks, "completed", "all", today)).toHaveLength(1);
  });

  it("range filter and calendar grid", () => {
    expect(filterByRange(tasks, { range: "7", today }).map((x: { id: string }) => x.id)).toEqual(["2"]);
    const grid = calendarGrid("2026-12");
    expect(grid.length % 7).toBe(0);
    expect(grid).toContain("2026-12-01");
    expect(grid).toContain("2026-12-31");
    expect(new Date(`${grid[0]}T00:00:00Z`).getUTCDay()).toBe(0);
    expect(shiftMonth("2026-12", 1)).toBe("2027-01");
  });
});

describe("text", () => {
  it("sanitises descriptions (no script, no event handlers, safe links)", () => {
    const html = sanitizeDescription('<p onclick="x()">Hi <script>alert(1)</script><a href="javascript:alert(1)">bad</a><a href="https://example.com">ok</a></p>');
    expect(html).not.toMatch(/script|onclick|javascript/i);
    expect(html).toContain('href="https://example.com"');
    expect(html).toContain('rel="noopener noreferrer"');
    expect(descriptionToText("<p>A &amp; B</p><ul><li>one</li></ul>")).toContain("A & B");
  });

  it("email lists and websites", () => {
    expect(parseEmailList("A@x.com; b@x.com, a@x.com nope")).toEqual({ emails: ["a@x.com", "b@x.com"], invalid: ["nope"] });
    expect(normalizeWebsite("example.com")).toMatch(/^https:\/\/example\.com/);
    expect(normalizeWebsite("")).toBeNull();
  });
});

describe("attachments", () => {
  const cfg = { cloud: "demo", apiKey: "key", apiSecret: "secret", folder: "shakilxvs" };

  it("checks the claimed type and size before signing", () => {
    expect(checkFileClaim({ fileName: "C:\\x\\Brief.PDF", size: 10, mimeType: "application/pdf" })).toMatchObject({ fileName: "Brief.PDF", extension: ".pdf", resource: "raw" });
    expect(() => checkFileClaim({ fileName: "a.exe", size: 10, mimeType: "application/octet-stream" })).toThrow(AttachmentError);
    expect(() => checkFileClaim({ fileName: "a.png", size: 10, mimeType: "application/pdf" })).toThrow(/does not match/);
    expect(() => checkFileClaim({ fileName: "a.png", size: 11 * 1024 * 1024, mimeType: "image/png" })).toThrow(/10 MB/);
    expect(() => checkFileClaim({ fileName: "a.png", size: 0, mimeType: "image/png" })).toThrow();
  });

  it("magic bytes and the signed upload", () => {
    expect(magicMatches(".pdf", new TextEncoder().encode("%PDF-1.7"))).toBe(true);
    expect(magicMatches(".png", new TextEncoder().encode("%PDF-1.7"))).toBe(false);
    const s = signUpload(cfg, "task-1", checkFileClaim({ fileName: "a.pdf", size: 5, mimeType: "application/pdf" }), 1_766_000_000_000);
    expect(s.url).toBe("https://api.cloudinary.com/v1_1/demo/raw/upload");
    expect(s.fields.public_id.startsWith(taskPrefix(cfg, "task-1"))).toBe(true);
    expect(s.fields.public_id.endsWith(".pdf")).toBe(true);
    expect(s.fields).toMatchObject({ type: "authenticated", timestamp: "1766000000", api_key: "key" });
    expect(s.fields.signature).toMatch(/^[0-9a-f]{40}$/);
    expect(JSON.stringify(s)).not.toContain("secret");
    expect(attachmentKind("x.XLSX")).toBe("office");
    expect(fmtBytes(2048)).toBe("2 KB");
  });
});

describe("dates and cron signature", () => {
  it("zones and date math", () => {
    expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
    expect(daysBetween("2026-12-22", "2026-12-20")).toBe(-2);
    expect(isValidZone("Asia/Dhaka")).toBe(true);
    expect(isValidZone("Mars/Base")).toBe(false);
    expect(todayIn("Asia/Dhaka", new Date("2026-12-22T19:00:00Z"))).toBe("2026-12-23");
    expect(zonedParts(new Date("2026-12-22T14:30:00Z"), "America/New_York")).toEqual({ date: "2026-12-22", hour: 9 });
  });

  it("signs and verifies with a 5-minute window", () => {
    const now = 1_766_000_000_000;
    const ts = String(now / 1000);
    const sig = signCron("s".repeat(32), ts, "{}");
    expect(verifyCron("s".repeat(32), ts, sig, "{}", now)).toBe(true);
    expect(verifyCron("s".repeat(32), ts, sig, '{"dryRun":true}', now)).toBe(false);
    expect(verifyCron("t".repeat(32), ts, sig, "{}", now)).toBe(false);
    expect(verifyCron("s".repeat(32), ts, sig, "{}", now + 301_000)).toBe(false);
    expect(verifyCron("s".repeat(32), null, sig, "{}", now)).toBe(false);
    expect(verifyCron("s".repeat(32), ts, null, "{}", now)).toBe(false);
  });
});

describe("reminder scheduling", () => {
  const prefs = { activityEmail: "owner@example.com", activityEmailEnabled: true, deadlineRemindersEnabled: true, timezone: "America/New_York" };
  it("digest runs only at or after 09:00 in the owner's zone, and only when enabled", () => {
    expect(digestWindow(prefs, new Date("2026-12-22T13:59:00Z"))).toMatchObject({ due: false, hour: 8 });
    expect(digestWindow(prefs, new Date("2026-12-22T14:00:00Z"))).toMatchObject({ due: true, date: "2026-12-22", hour: 9 });
    // The daily Vercel cron (03:00 UTC) is 22:00 the day before in New York: still after 09:00.
    expect(digestWindow(prefs, new Date("2026-12-23T03:00:00Z"))).toMatchObject({ due: true, date: "2026-12-22" });
    expect(digestWindow({ ...prefs, deadlineRemindersEnabled: false }, new Date("2026-12-22T15:00:00Z")).due).toBe(false);
    expect(digestWindow({ ...prefs, activityEmail: "" }, new Date("2026-12-22T15:00:00Z")).due).toBe(false);
    expect(runKey("2026-12-22", 7)).toBe("taskxvs-deadline-2026-12-22-7d");
  });
});

describe("email builders", () => {
  type B = typeof workBusinesses.$inferSelect;
  type T = typeof workTasks.$inferSelect;
  const business = { id: "b1", name: "Acme", notificationEmails: ["ops@example.com", "team@example.com"], emailNotifications: true, archivedAt: null } as unknown as B;
  const task = { id: "t1", title: "Ship it", description: "<p>Do the <b>thing</b></p>", status: "done", priority: "high", deadline: "2026-12-24", completionNote: "Done well", updatedAt: new Date("2026-12-22T00:00:00Z") } as unknown as T;
  const base = "https://shakilxvs.com";

  it("business emails go to each address, only when notifications are on and not archived", () => {
    const mails = businessTaskEmails(business, task, "Task done", base, "Design");
    expect(mails.map((m) => m.to)).toEqual(["ops@example.com", "team@example.com"]);
    expect(mails[0]).toMatchObject({ template: "work-task-update", props: { event: "Task done", completionNote: "Done well", url: taskLink(base, "t1") } });
    expect(mails[0].idempotencyKey).toBe(`work-task-t1-task-done-${task.updatedAt.getTime()}`);
    expect(businessTaskEmails({ ...business, emailNotifications: false }, task, "Task added", base)).toEqual([]);
    expect(businessTaskEmails({ ...business, archivedAt: new Date() }, task, "Task added", base)).toEqual([]);
    expect(businessTaskEmails(business, task, "Task added", base)[0].props).toMatchObject({ completionNote: undefined });
  });

  it("owner activity email only for members, never the owner's own changes", () => {
    const prefs = { activityEmail: "owner@example.com", activityEmailEnabled: true, deadlineRemindersEnabled: true, timezone: "America/New_York" };
    const act = { id: "a1", title: "Changed Ship it to Done", details: { from: "todo", to: "done" } };
    expect(ownerActivityEmail(prefs, { isOwner: true, name: "Owner" }, act, "Acme", base)).toBeNull();
    expect(ownerActivityEmail({ ...prefs, activityEmailEnabled: false }, { isOwner: false, name: "Alice" }, act, "Acme", base)).toBeNull();
    const mail = ownerActivityEmail(prefs, { isOwner: false, name: "Alice" }, act, "Acme", base);
    expect(mail).toMatchObject({ to: "owner@example.com", idempotencyKey: "work-activity-a1" });
    expect(changeRows({ before: { notes: "secret" }, after: { notes: "new secret" } })).toEqual([["Private notes", "(private)", "(changed)"]].map((r) => [expect.any(String), r[1], r[2]]));
  });

  it("assigned and comment emails skip the person who acted", () => {
    const people = [
      { id: "u1", email: "alice@example.com" },
      { id: "u2", email: "bob@example.com" },
    ];
    expect(assignedEmails(people, { userId: "u1", name: "Alice" }, task, business, base).map((m) => m.to)).toEqual(["bob@example.com"]);
    const c = commentEmails(people, { userId: "u2", name: "Bob" }, task, business, { id: "c1", body: "Looks good" }, base);
    expect(c.map((m) => m.to)).toEqual(["alice@example.com"]);
    expect(c[0].idempotencyKey).toBe("work-comment-c1-u1");
  });
});

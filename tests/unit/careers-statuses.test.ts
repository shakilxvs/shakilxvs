import { beforeAll, describe, expect, it, vi } from "vitest";
import { createPgliteDb, type Db } from "@/lib/db/client";
import { migratePglite } from "@/lib/db/migrate";
import { jobs } from "@/lib/db/schema";
import { dhakaDay } from "@/lib/format";
import { CLOSED_STATUSES, NOTICE_KEYS, deadlinePassed, roleView } from "@/modules/recruitment/role-status";
import { STRING_DEFS, t } from "@/modules/site/strings";

vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ updateTag: () => undefined, revalidateTag: () => undefined, revalidatePath: () => undefined, unstable_cache: (fn: () => unknown) => fn }));

const { dbApplyTarget } = await import("@/modules/recruitment/forms");
const { dbClosedJob, jobToRow } = await import("@/modules/recruitment/repo");

describe("deadline", () => {
  it("takes applications through the whole last day, in Dhaka", () => {
    expect(deadlinePassed(null, "2027-01-31")).toBe(false);
    expect(deadlinePassed(undefined, "2027-01-31")).toBe(false);
    expect(deadlinePassed("2027-01-31", "2027-01-31")).toBe(false);
    expect(deadlinePassed("2027-01-30", "2027-01-31")).toBe(true);
    expect(deadlinePassed("2027-02-01", "2027-01-31")).toBe(false);
  });

  it("counts the day in Dhaka (UTC+6), not in UTC", () => {
    // 20:00 UTC on the 31st is already 02:00 on 1 February in Dhaka.
    expect(dhakaDay(new Date("2027-01-31T20:00:00Z"))).toBe("2027-02-01");
    expect(deadlinePassed("2027-01-31", dhakaDay(new Date("2027-01-31T17:59:00Z")))).toBe(false);
    expect(deadlinePassed("2027-01-31", dhakaDay(new Date("2027-01-31T18:00:00Z")))).toBe(true);
  });

  it("shows an open role past its deadline as Deadline passed in the console", () => {
    expect(roleView({ status: "published", sample: false, validThrough: "2027-01-30" }, false, "2027-01-31")).toBe("expired");
    expect(roleView({ status: "published", sample: false, validThrough: "2027-01-31" }, false, "2027-01-31")).toBe("live");
    // A hidden sample says so first; a closed status wins over the date.
    expect(roleView({ status: "published", sample: true, validThrough: "2027-01-30" }, false, "2027-01-31")).toBe("sample-hidden");
    expect(roleView({ status: "filled", sample: false, validThrough: "2027-01-30" }, false, "2027-01-31")).toBe("closed");
  });
});

describe("public notices", () => {
  it("every closed status and the deadline has editable wording in Texts → Apply page", () => {
    for (const key of [...Object.values(NOTICE_KEYS), "apply.notice.open_roles"]) {
      const def = STRING_DEFS[key as keyof typeof STRING_DEFS];
      expect(def, key).toBeDefined();
      expect(def.group).toBe("Apply page");
    }
    for (const status of CLOSED_STATUSES) expect(NOTICE_KEYS[status]).toBeDefined();
    expect(t({}, NOTICE_KEYS.deadline, { date: "31 Jan 2027" })).toBe("Applications for this role closed on 31 Jan 2027.");
    expect(t({ [NOTICE_KEYS.filled]: "Filled, thanks!" }, NOTICE_KEYS.filled)).toBe("Filled, thanks!");
  });
});

describe("statuses in the database", () => {
  let db: Db;
  const role = (slug: string, status: (typeof jobs.$inferInsert)["status"], validThrough?: string) => ({
    ...jobToRow({
      slug,
      title: `Role ${slug}`,
      department: "engineering",
      location: "Remote",
      remote: "remote",
      employmentType: "FULL_TIME",
      summary: "A role.",
      responsibilities: ["Work"],
      requirements: ["Skill"],
      niceToHave: [],
      process: [],
      postedAt: "2026-12-01",
      ...(validThrough ? { validThrough } : {}),
    }),
    status,
  });

  beforeAll(async () => {
    const made = createPgliteDb();
    db = made.db;
    await migratePglite(made.client);
    await db.insert(jobs).values([
      role("st-open", "published", "2027-03-31"),
      role("st-draft", "draft"),
      role("st-paused", "paused"),
      role("st-review", "under_review"),
      role("st-filled", "filled"),
      role("st-closed", "closed"),
      role("st-archived", "archived"),
    ]);
  });

  it("only an open role has an apply target, and it carries the deadline", async () => {
    expect(await dbApplyTarget(db, "st-open")).toMatchObject({ slug: "st-open", validThrough: "2027-03-31" });
    for (const slug of ["st-draft", "st-paused", "st-review", "st-filled", "st-closed", "st-archived"]) {
      expect(await dbApplyTarget(db, slug), slug).toBeNull();
    }
  });

  it("paused, under review, filled and closed roles keep a page with their status; others have none", async () => {
    expect(await dbClosedJob(db, "st-paused")).toMatchObject({ status: "paused", job: { title: "Role st-paused" } });
    expect((await dbClosedJob(db, "st-review"))?.status).toBe("under_review");
    expect((await dbClosedJob(db, "st-filled"))?.status).toBe("filled");
    expect((await dbClosedJob(db, "st-closed"))?.status).toBe("closed");
    for (const slug of ["st-open", "st-draft", "st-archived", "nope"]) expect(await dbClosedJob(db, slug), slug).toBeNull();
  });
});

import { eq } from "drizzle-orm";
import { beforeAll, describe, expect, it } from "vitest";
import { createPgliteDb, type Db } from "@/lib/db/client";
import { migratePglite } from "@/lib/db/migrate";
import { inquiries } from "@/lib/db/schema";
import { leadFromFormData, leadSchema, leadToBrief } from "@/modules/assistant/lead";
import { storeLead } from "@/modules/assistant/lead-store";
import { briefSchema } from "@/modules/inquiries/schema";

let db: Db;
beforeAll(async () => {
  const pg = createPgliteDb();
  await migratePglite(pg.client);
  db = pg.db;
});

const fd = (o: Record<string, string>) => {
  const f = new FormData();
  for (const [k, v] of Object.entries(o)) f.set(k, v);
  return f;
};

describe("assistant lead", () => {
  it("needs a name, a valid email, a real brief and consent", () => {
    const bad = leadSchema.safeParse(leadFromFormData(fd({ name: "", email: "nope", brief: "hi" })));
    expect(bad.success).toBe(false);
    const paths = bad.error!.issues.map((i) => i.path[0]);
    expect(paths).toEqual(expect.arrayContaining(["name", "email", "brief", "consent"]));
  });

  it("maps to a valid contact brief", () => {
    const lead = leadSchema.parse(
      leadFromFormData(fd({ name: "Rina", email: " rina@example.com ", brief: "A booking app for our clinic.", consent: "on", sessionId: "" })),
    );
    expect(lead.sessionId).toBeUndefined();
    expect(briefSchema.safeParse(leadToBrief(lead)).success).toBe(true);
  });

  it("is saved as an inbox inquiry with source assistant", async () => {
    const lead = leadSchema.parse({ name: "Rina", email: "rina@example.com", brief: "A booking app for our clinic.", consent: "on" });
    const id = await storeLead(db, lead, "SX-AI-1");
    const [row] = await db.select().from(inquiries).where(eq(inquiries.id, id));
    expect(row).toMatchObject({ ref: "SX-AI-1", source: "assistant", name: "Rina", email: "rina@example.com", status: "new" });
    expect(row.message).toBe("A booking app for our clinic.");
  });
});

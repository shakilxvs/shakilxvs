import { readFileSync } from "node:fs";
import path from "node:path";
import { eq } from "drizzle-orm";
import { beforeEach, describe, expect, it } from "vitest";
import type { PGlite } from "@electric-sql/pglite";
import { createPgliteDb, type Db } from "@/lib/db/client";
import { migratePglite } from "@/lib/db/migrate";
import { siteSettings } from "@/lib/db/schema";
import { jobPostingLd, organizationLd, websiteLd } from "@/lib/seo/jsonld";
import { SITE } from "@/lib/site";
import { allowed, applyExclude, normalisePath, NO_EXCLUDE, resolveExclude } from "@/modules/assistant/exclude";
import { assistantSettings } from "@/modules/assistant/schema";
import { providerEnv } from "@/modules/assistant/provider";
import { getAssistantSettings, saveAssistantCopy, saveAssistantExclude } from "@/modules/assistant/store";
import { DEFAULT_COPY } from "@/modules/assistant/copy";
import { clean, listEmailCopy, saveEmailCopy } from "@/modules/email/copy-store";
import { emailCopy } from "@/modules/email/schema";
import { renderTemplate } from "@/modules/email/templates";
import { settingsSchema } from "@/modules/settings/admin-schema";
import { dbGetSettings, dbSaveSettings } from "@/modules/settings/repo";
import { BUILT_IN_SHARE, EMPTY_SEO_DEFAULTS, orgFacts, resolveSeoDefaults, shareCardText } from "@/modules/settings/seo";
import { setEmailCopy } from "../../emails/_components/copy";

describe("search and sharing defaults", () => {
  it("reads any stored JSON field by field, keeping good values", () => {
    expect(resolveSeoDefaults(null)).toEqual(EMPTY_SEO_DEFAULTS);
    expect(resolveSeoDefaults("junk")).toEqual(EMPTY_SEO_DEFAULTS);
    const r = resolveSeoDefaults({
      orgName: " shakilxvs studio ",
      orgDescription: 42,
      sameAs: ["https://clutch.co/profile/shakilxvs", "http://insecure.example", "not a link"],
      shareTitle: "Software for growing teams",
      shareImage: { path: "v1/share/card", alt: "Card", width: 1200, height: 630 },
      extra: "ignored",
    });
    expect(r).toEqual({
      orgName: "shakilxvs studio",
      orgDescription: "",
      sameAs: ["https://clutch.co/profile/shakilxvs"],
      shareTitle: "Software for growing teams",
      shareKicker: "",
      shareImage: { path: "v1/share/card", alt: "Card", width: 1200, height: 630 },
    });
    expect(resolveSeoDefaults({ shareImage: { path: "" } }).shareImage).toBeNull();
  });

  it("falls back to the studio facts and merges profiles without repeats", () => {
    const empty = orgFacts(EMPTY_SEO_DEFAULTS);
    expect(empty.name).toBe(SITE.name);
    expect(empty.description).toBe(SITE.description);
    expect(empty.sameAs).toEqual(SITE.socials.map((s) => s.href));
    const set = orgFacts(
      { ...EMPTY_SEO_DEFAULTS, orgName: "Studio X", sameAs: ["https://a.example", "https://github.com/shakilxvs"] },
      { socials: ["https://github.com/shakilxvs"], seoDescription: "From settings." },
    );
    expect(set).toEqual({ name: "Studio X", description: "From settings.", sameAs: ["https://github.com/shakilxvs", "https://a.example"] });
    expect(shareCardText(EMPTY_SEO_DEFAULTS)).toEqual(BUILT_IN_SHARE);
    expect(shareCardText({ ...EMPTY_SEO_DEFAULTS, shareKicker: "Studio" }).kicker).toBe("Studio");
  });

  it("the settings form folds the new fields into seoDefaults and checks the links", () => {
    const base = {
      showPlaceholders: "",
      replyWindow: "",
      contactEmail: "hey@shakilxvs.com",
      socials: "[]",
      seoTitle: "",
      seoDescription: "",
      showClientLogos: "on",
      clientLogosTitle: "Worked with",
      orgName: "shakilxvs",
      orgDescription: "A studio.",
      sameAs: "https://clutch.co/x\n\n https://behance.net/y ",
      shareTitle: "",
      shareKicker: "",
      shareImage: JSON.stringify({ path: "v1/x", alt: "", width: 1200, height: 630 }),
    };
    const ok = settingsSchema.safeParse(base);
    expect(ok.success).toBe(true);
    expect(ok.data?.seoDefaults).toEqual({
      orgName: "shakilxvs",
      orgDescription: "A studio.",
      sameAs: ["https://clutch.co/x", "https://behance.net/y"],
      shareTitle: "",
      shareKicker: "",
      shareImage: { path: "v1/x", alt: "", width: 1200, height: 630 },
    });
    expect(settingsSchema.safeParse({ ...base, sameAs: "clutch.co/x" }).success).toBe(false);
  });

  it("JSON-LD uses the owner's name and description", () => {
    const org = { name: "Studio X", description: "We build.", sameAs: ["https://a.example"] };
    const ld = organizationLd(org.sameAs, [{ slug: "web", name: "Web", description: "" }], org);
    expect(ld).toMatchObject({ name: "Studio X", description: "We build.", sameAs: ["https://a.example"] });
    expect((ld.hasOfferCatalog as { name: string }).name).toBe("Studio X services");
    expect(websiteLd(org).name).toBe("Studio X");
    expect(organizationLd().name).toBe(SITE.name);
    const job = jobPostingLd({ title: "Dev", path: "/careers/dev", description: "x", datePosted: "2026-12-01", employmentType: "FULL_TIME", remote: true, orgName: "Studio X" });
    expect((job.hiringOrganization as { name: string }).name).toBe("Studio X");
  });
});

describe("assistant exclusions", () => {
  it("normalises stored rules and drops what it doesn't know", () => {
    expect(resolveExclude(undefined)).toEqual(NO_EXCLUDE);
    expect(resolveExclude({ kinds: ["job", "nope", "job"], urls: ["/privacy/", "terms", 5, "/insights/*", "/privacy"] })).toEqual({
      kinds: ["job"],
      urls: ["/privacy", "/terms", "/insights/*"],
    });
    expect(normalisePath("https://shop.example.com/")).toBe("https://shop.example.com");
    expect(normalisePath("/work/x?y=1")).toBe("/work/x");
  });

  it("leaves out whole types, single pages and everything under a /* rule", () => {
    const docs = [
      { kind: "job" as const, url: "/careers/dev" },
      { kind: "page" as const, url: "/privacy" },
      { kind: "page" as const, url: "/insights" },
      { kind: "insight" as const, url: "/insights/how-we-quote" },
      { kind: "project" as const, url: "/work/pelli" },
    ];
    const ex = resolveExclude({ kinds: ["job"], urls: ["/privacy", "/insights/*"] });
    expect(applyExclude(docs, ex).map((d) => d.url)).toEqual(["/insights", "/work/pelli"]);
    expect(allowed({ kind: "project", url: "/work/pelli/" }, resolveExclude({ urls: ["/work/pelli"] }))).toBe(false);
    expect(applyExclude(docs, NO_EXCLUDE)).toBe(docs);
  });

  it("the provider panel reads variable names and set/not set, never values", () => {
    const env = { ASSISTANT_PROVIDER: "openai-compatible", ASSISTANT_BASE_URL: "https://api.example/v1", ASSISTANT_API_KEY: "sk-secret-value", ASSISTANT_MODEL: "" };
    const rows = providerEnv(env);
    expect(rows).toEqual([
      { name: "ASSISTANT_PROVIDER", set: true },
      { name: "ASSISTANT_MODEL", set: false },
      { name: "ASSISTANT_BASE_URL", set: true },
      { name: "ASSISTANT_API_KEY", set: true },
    ]);
    expect(JSON.stringify(rows)).not.toContain("sk-secret-value");
    expect(providerEnv({}).map((r) => r.name)).toEqual(["ASSISTANT_PROVIDER"]);
  });
});

// drizzle/0032_editable_seo_email_assistant.sql: a new table and two columns, additive only.
const SQL = readFileSync(path.join(process.cwd(), "drizzle/0032_editable_seo_email_assistant.sql"), "utf8").split("--> statement-breakpoint");

describe("0032 migration and stores (PGlite)", () => {
  let db: Db;
  let client: PGlite;
  beforeEach(async () => {
    const pg = createPgliteDb();
    await migratePglite(pg.client);
    db = pg.db;
    client = pg.client;
  });

  it("is idempotent and changes nothing already saved", async () => {
    await db.insert(siteSettings).values({ id: 1, contactEmail: "hey@shakilxvs.com", seoTitle: "Kept", replyWindow: "one day" }).onConflictDoNothing();
    await db.update(siteSettings).set({ seoTitle: "Kept", replyWindow: "one day" }).where(eq(siteSettings.id, 1));
    await saveAssistantCopy(db, { ...DEFAULT_COPY, launcherLabel: "Ask us" }, null);
    const [s0] = await db.select().from(siteSettings);
    const [a0] = await db.select().from(assistantSettings);
    for (let i = 0; i < 2; i++) for (const stmt of SQL) if (stmt.trim()) await client.exec(stmt);
    const [s1] = await db.select().from(siteSettings);
    const [a1] = await db.select().from(assistantSettings);
    expect(s1).toEqual(s0);
    expect(a1).toEqual(a0);
    expect(s1.seoDefaults).toBeNull();
    expect(a1.exclude).toEqual({});
    expect((await getAssistantSettings(db)).copy.launcherLabel).toBe("Ask us");
  });

  it("settings keep seoDefaults through a save", async () => {
    const before = await dbGetSettings(db);
    const seoDefaults = { ...EMPTY_SEO_DEFAULTS, orgName: "Studio X", sameAs: ["https://a.example"] };
    await dbSaveSettings(db, { ...before, seoDefaults }, null);
    expect((await dbGetSettings(db)).seoDefaults).toEqual(seoDefaults);
  });

  it("assistant exclusions round-trip without touching the other settings", async () => {
    await saveAssistantCopy(db, { ...DEFAULT_COPY, launcherLabel: "Ask us" }, null);
    await saveAssistantExclude(db, { kinds: ["person"], urls: ["/privacy"] }, null);
    const s = await getAssistantSettings(db);
    expect(s.exclude).toEqual({ kinds: ["person"], urls: ["/privacy"] });
    expect(s.copy.launcherLabel).toBe("Ask us");
  });

  it("email wording stores only what differs from the built-in text", async () => {
    await saveEmailCopy(db, "password-reset", { subject: "Reset your password, {minutes} min", heading: "Reset your password", intro: "  " }, null);
    expect(await listEmailCopy(db)).toEqual({ "password-reset": { subject: "Reset your password, {minutes} min" } });
    // Unknown keys in a stored row never render.
    await db.update(emailCopy).set({ copy: { subject: "S", bogus: "x" } }).where(eq(emailCopy.template, "password-reset"));
    expect((await listEmailCopy(db))["password-reset"]).toEqual({ subject: "S" });
    expect(clean("password-reset", { heading: 5 })).toEqual({});
    // Back to built-in: the row goes away.
    await saveEmailCopy(db, "password-reset", {}, null);
    expect(await listEmailCopy(db)).toEqual({});
  });

  it("saved wording reaches the rendered email, and the footer line every email", async () => {
    const props = { url: "https://shakilxvs.com/reset?token=t", expiresInMinutes: 30 };
    const plain = await renderTemplate("password-reset", props);
    expect(plain.subject).toBe("Reset your shakilxvs password");
    setEmailCopy({ "password-reset": { subject: "New password ({minutes} min)", button: "Choose a password" }, _layout: { footer_extra: "Sent from Dhaka." } });
    try {
      const r = await renderTemplate("password-reset", props);
      expect(r.subject).toBe("New password (30 min)");
      expect(r.html).toContain("Choose a password");
      expect(r.text).toContain("Sent from Dhaka.");
    } finally {
      setEmailCopy(undefined);
    }
    expect((await renderTemplate("password-reset", props)).html).toBe(plain.html);
  });
});

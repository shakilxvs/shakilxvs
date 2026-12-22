import { beforeEach, describe, expect, it, vi } from "vitest";

const state = vi.hoisted(() => ({ dbCalls: 0, fail: false }));

vi.mock("next/cache", () => ({ unstable_cache: (fn: () => unknown) => fn }));
vi.mock("@/lib/db", () => ({
  getDb: () => {
    state.dbCalls += 1;
    if (state.fail) throw new Error("connection refused");
    return { fake: true };
  },
}));

const { contentFromDb, readContent, CONTENT_TAGS } = await import("@/modules/content/source");

describe("contentFromDb", () => {
  const URL = "postgres://u:p@example.neon.tech/db";
  const cases: [Record<string, string>, boolean, string][] = [
    [{}, false, "no env: seed"],
    [{ DATABASE_URL: URL }, true, "DATABASE_URL: db"],
    [{ CONTENT_SOURCE: "seed", DATABASE_URL: URL }, false, "forced seed wins"],
    [{ CONTENT_SOURCE: "db" }, true, "forced db uses local PGlite"],
    [{ CONTENT_SOURCE: "db", NEXT_PHASE: "phase-production-build" }, false, "PGlite build: seed"],
    [{ DATABASE_URL: URL, NEXT_PHASE: "phase-production-build" }, true, "Neon build: db"],
  ];
  it.each(cases)("%j -> %s (%s)", (env, expected) => {
    expect(contentFromDb(env)).toBe(expected);
  });
});

describe("readContent", () => {
  const seed = () => ["from seed"];
  const opts = { tag: CONTENT_TAGS.services, key: ["list"], seed, db: async () => ["from db"] };

  beforeEach(() => {
    state.dbCalls = 0;
    state.fail = false;
    delete process.env.CONTENT_SOURCE;
    delete process.env.DATABASE_URL;
  });

  it("uses the seed and never touches the DB without DATABASE_URL", async () => {
    expect(await readContent(opts)).toEqual(["from seed"]);
    expect(state.dbCalls).toBe(0);
  });

  it("reads the DB when it is the source", async () => {
    process.env.CONTENT_SOURCE = "db";
    expect(await readContent(opts)).toEqual(["from db"]);
    expect(state.dbCalls).toBe(1);
  });

  it("falls back to the seed and logs when the DB fails", async () => {
    process.env.CONTENT_SOURCE = "db";
    state.fail = true;
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    expect(await readContent(opts)).toEqual(["from seed"]);
    expect(JSON.parse(String(log.mock.calls[0][0]))).toMatchObject({ event: "content.db_read_failed", tag: "content:services" });
    log.mockRestore();
  });

  it("falls back when the query itself throws", async () => {
    process.env.CONTENT_SOURCE = "db";
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    const res = await readContent({ ...opts, db: async () => Promise.reject(new Error("relation does not exist")) });
    expect(res).toEqual(["from seed"]);
    log.mockRestore();
  });
});

import { describe, expect, it } from "vitest";
import {
  LOG_TYPES,
  countLogPosts,
  getLogNeighbours,
  getLogPost,
  getLogProfile,
  listLatestLogPosts,
  listLogPostIds,
  listLogPosts,
} from "@/modules/log";

const on = { includeSamples: true };
const off = { includeSamples: false };

describe("log queries", () => {
  it("lists posts newest first", async () => {
    for (const opts of [on, off]) {
      const posts = await listLogPosts(opts);
      for (let i = 1; i < posts.length; i++) expect(posts[i - 1].postedAt >= posts[i].postedAt).toBe(true);
    }
  });

  it("includes labelled samples only when asked", async () => {
    const withSamples = await listLogPosts(on);
    const without = await listLogPosts(off);
    expect(without.some((p) => p.sample)).toBe(false);
    expect(withSamples.filter((p) => p.sample).length).toBeGreaterThan(0);
    expect(withSamples.length).toBe(without.length + withSamples.filter((p) => p.sample).length);
  });

  it("filters by type", async () => {
    for (const type of LOG_TYPES) {
      const posts = await listLogPosts({ ...on, type });
      expect(posts.every((p) => p.type === type)).toBe(true);
    }
  });

  it("counts per type add up to all", async () => {
    for (const opts of [on, off]) {
      const counts = await countLogPosts(opts);
      const posts = await listLogPosts(opts);
      expect(counts.all).toBe(posts.length);
      expect(LOG_TYPES.reduce((n, t) => n + counts[t], 0)).toBe(counts.all);
      for (const t of LOG_TYPES) expect(counts[t]).toBe(posts.filter((p) => p.type === t).length);
    }
  });

  it("limits the latest posts", async () => {
    const latest = await listLatestLogPosts(2, off);
    expect(latest).toHaveLength(2);
    expect(latest.map((p) => p.id)).toEqual((await listLogPosts(off)).slice(0, 2).map((p) => p.id));
  });

  it("finds posts by id; unknown ids and hidden samples return null", async () => {
    const [real] = await listLogPosts(off);
    expect((await getLogPost(real.id, off))?.id).toBe(real.id);
    expect(await getLogPost("no-such-post", on)).toBeNull();

    const sample = (await listLogPosts(on)).find((p) => p.sample)!;
    expect((await getLogPost(sample.id, on))?.sample).toBe(true);
    expect(await getLogPost(sample.id, off)).toBeNull();
  });

  it("lists unique ids in feed order", async () => {
    const ids = await listLogPostIds(on);
    expect(new Set(ids).size).toBe(ids.length);
    expect(ids).toEqual((await listLogPosts(on)).map((p) => p.id));
    expect((await listLogPostIds(off)).length).toBeLessThan(ids.length);
  });

  it("gives neighbours in feed order, with no wrap at the ends", async () => {
    const posts = await listLogPosts(on);
    const first = await getLogNeighbours(posts[0].id, on);
    expect(first).toMatchObject({ prev: null, position: 1, total: posts.length });
    expect(first?.next?.id).toBe(posts[1].id);

    const last = await getLogNeighbours(posts[posts.length - 1].id, on);
    expect(last?.next).toBeNull();
    expect(last?.prev?.id).toBe(posts[posts.length - 2].id);
    expect(last?.position).toBe(posts.length);

    expect(await getLogNeighbours("no-such-post", on)).toBeNull();
  });

  it("builds the profile from real posts only", async () => {
    const profile = await getLogProfile();
    const real = await listLogPosts(off);
    expect(profile.handle).toBe("@shakilxvs");
    expect(profile.postCount).toBe(real.length);
    const oldest = real[real.length - 1];
    expect(profile.since).toBe(new Date(oldest.postedAt).getUTCFullYear());
  });
});

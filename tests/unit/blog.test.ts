import { describe, expect, it } from "vitest";
import { markdownToBlocks, stripInline } from "@/lib/markdown";
import {
  getPost,
  listLatestPosts,
  listPostSlugs,
  listPostTopics,
  listPosts,
  listRelatedPosts,
  postText,
} from "@/modules/blog";

describe("blog queries", () => {
  it("lists posts newest first", async () => {
    const posts = await listPosts();
    expect(posts.length).toBeGreaterThan(0);
    for (let i = 1; i < posts.length; i++) {
      expect(posts[i - 1].publishedAt >= posts[i].publishedAt).toBe(true);
    }
  });

  it("filters by practice and by tag", async () => {
    const all = await listPosts();
    const practice = all[0].practice;
    const byPractice = await listPosts({ practice });
    expect(byPractice.length).toBeGreaterThan(0);
    expect(byPractice.every((p) => p.practice === practice)).toBe(true);

    const tag = all[0].tags[0];
    const byTag = await listPosts({ tag });
    expect(byTag.every((p) => p.tags.includes(tag))).toBe(true);

    expect(await listPosts({ practice: "no-such-practice" })).toEqual([]);
  });

  it("limits the latest posts", async () => {
    const latest = await listLatestPosts(1);
    expect(latest).toHaveLength(1);
    expect(latest[0].slug).toBe((await listPosts())[0].slug);
  });

  it("finds a post by slug and returns null for unknown slugs", async () => {
    const [first] = await listPostSlugs();
    expect((await getPost(first))?.slug).toBe(first);
    expect(await getPost("no-such-post")).toBeNull();
  });

  it("lists every slug once, in feed order", async () => {
    const slugs = await listPostSlugs();
    expect(new Set(slugs).size).toBe(slugs.length);
    expect(slugs).toEqual((await listPosts()).map((p) => p.slug));
  });

  it("counts topics so they add up to the total", async () => {
    const topics = await listPostTopics();
    const total = topics.reduce((n, t) => n + t.count, 0);
    expect(total).toBe((await listPosts()).length);
    for (const t of topics) expect((await listPosts({ practice: t.practice })).length).toBe(t.count);
  });

  it("relates other posts, same topic first, never the post itself", async () => {
    const posts = await listPosts();
    for (const post of posts) {
      const related = await listRelatedPosts(post.slug, 5);
      expect(related.some((p) => p.slug === post.slug)).toBe(false);
      expect(related).toHaveLength(Math.min(5, posts.length - 1));
      const firstOther = related.findIndex((p) => p.practice !== post.practice);
      if (firstOther >= 0) expect(related.slice(firstOther).every((p) => p.practice !== post.practice)).toBe(true);
    }
    expect(await listRelatedPosts(posts[0].slug, 0)).toEqual([]);
  });

  it("flattens a post to plain text", async () => {
    const post = (await listPosts())[0];
    const text = postText(post);
    // The seed body is markdown; its plain text keeps every heading and paragraph, without syntax.
    for (const b of markdownToBlocks(post.body)) {
      const sample = stripInline("text" in b ? b.text : b.items[0]);
      expect(text).toContain(sample);
    }
    expect(text).not.toMatch(/^#+ |\*\*/m);
  });
});

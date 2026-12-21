import { siteUrl } from "@/lib/site-url";
import { SITE } from "@/lib/site";
import { listPosts } from "@/modules/blog";
import { listProjects } from "@/modules/projects";
import { listPractices } from "@/modules/services";

export const dynamic = "force-static";

/** /llms.txt: a plain map of the site for AI assistants (https://llmstxt.org). */
export async function GET() {
  const base = siteUrl();
  const [practices, projects, posts] = await Promise.all([listPractices(), listProjects(), listPosts()]);
  const lines = [
    `# ${SITE.name}`,
    "",
    `> ${SITE.description}`,
    "",
    `Based in ${SITE.location.city}, ${SITE.location.country} (${SITE.location.timezone}), working with clients worldwide. Contact: ${SITE.email}. Start a project: ${base}/contact`,
    "",
    "## Services",
    ...practices.map((p) => `- [${p.name}](${base}/services/${p.slug}): ${p.lead}`),
    "",
    "## Work",
    ...projects.map((p) => `- [${p.title}](${base}/work/${p.slug}): ${p.summary}`),
    "",
    "## Insights",
    ...posts.map((p) => `- [${p.title}](${base}/insights/${p.slug}): ${p.excerpt}`),
    "",
    "## Studio",
    `- [About](${base}/about): who we are and how we work`,
    `- [Team](${base}/team): the people behind ${SITE.name}`,
    `- [Careers](${base}/careers): open roles and general applications`,
    `- [LogBook](${base}/log): ${SITE.founder.name}'s photos, clips, notes and voice memos`,
    "",
    "## Optional",
    `- [Privacy](${base}/privacy)`,
    `- [Terms](${base}/terms)`,
    `- [Sitemap](${base}/sitemap.xml)`,
    "",
  ];
  return new Response(lines.join("\n"), {
    headers: { "Content-Type": "text/plain; charset=utf-8" },
  });
}

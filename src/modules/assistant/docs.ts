import "server-only";
import { contentToPlainText } from "@/lib/rich-text";
import { SITE } from "@/lib/site";
import { listPosts, postText } from "@/modules/blog";
import { isConcept, listProjects, longText } from "@/modules/projects";
import { listProfilePeople } from "@/modules/people";
import { departmentName, listJobs } from "@/modules/recruitment";
import { getServiceExtras, listPractices, practiceName } from "@/modules/services";
import { getShopVisible, listShopProducts } from "@/modules/shop/queries";
import { shopUrl } from "@/modules/shop/urls";
import type { AssistantDoc } from "./search";

/**
 * Every public page the assistant may answer from, read through the same queries the pages
 * use (published rows only; samples and drafts never). Team profiles are every /team/<handle>
 * page (samples never). The shop (its host, its products) only while it is visible with a real product.
 */
export async function collectDocs(): Promise<AssistantDoc[]> {
  const [practices, projects, posts, jobs, extras, people, shopOn] = await Promise.all([
    listPractices(),
    listProjects(),
    listPosts(),
    listJobs({ includeSamples: false }),
    getServiceExtras(),
    listProfilePeople({ includeSamples: false }),
    getShopVisible({ includeSamples: false }),
  ]);
  const products = shopOn ? (await listShopProducts()).filter((p) => !p.sample) : [];

  const docs: AssistantDoc[] = [];
  for (const p of practices) {
    docs.push({
      id: `service:${p.slug}`,
      kind: "service",
      title: p.name,
      url: `/services/${p.slug}`,
      summary: p.lead,
      text: [p.headline, p.short, ...p.includes.map((i) => `${i.title}: ${i.text}`), `Deliverables: ${p.deliverables.join(", ")}.`].join("\n"),
      keywords: [...p.serviceTypes, ...p.tools],
    });
  }
  for (const p of projects) {
    docs.push({
      id: `project:${p.slug}`,
      kind: "project",
      title: p.title,
      url: `/work/${p.slug}`,
      summary: p.summary,
      text: [
        `${isConcept(p) || !p.client.trim() ? "A studio exploration, not a client project." : `Client: ${p.client}.`} Industry: ${p.industry}. Practice: ${practiceName(p.practice)}.`,
        contentToPlainText(longText(p.body)),
        contentToPlainText(longText(p.challenges)),
        contentToPlainText(longText(p.solutions)),
      ]
        .filter(Boolean)
        .join("\n"),
      keywords: [...p.stack, ...p.tags, p.industry],
    });
  }
  for (const p of posts) {
    docs.push({
      id: `insight:${p.slug}`,
      kind: "insight",
      title: p.title,
      url: `/insights/${p.slug}`,
      summary: p.excerpt,
      text: postText(p),
      keywords: [...p.tags, practiceName(p.practice)],
    });
  }
  for (const j of jobs) {
    docs.push({
      id: `job:${j.slug}`,
      kind: "job",
      title: `${j.title} (open role)`,
      url: `/careers/${j.slug}`,
      summary: j.summary,
      text: [
        `${departmentName(j.department)}. ${j.location}.${j.pay ? ` Pay: ${j.pay}.` : ""}`,
        contentToPlainText(j.description),
        ...j.responsibilities,
        ...j.requirements,
      ]
        .filter(Boolean)
        .join("\n"),
      keywords: ["job", "hiring", "career", "role", departmentName(j.department)],
    });
  }
  for (const p of people) {
    docs.push({
      id: `person:${p.handle}`,
      kind: "person",
      title: p.name,
      url: `/team/${p.handle}`,
      summary: `${p.role}${p.alumni ? " (former member)" : ""}. Based in ${p.location}.`,
      // Copy still waiting for the owner's approval (drafts) is left out.
      text: [p.bioIsDraft ? "" : p.bio, !p.focusIsDraft && p.focus.length ? `Focus: ${p.focus.join(", ")}.` : ""].filter(Boolean).join("\n"),
      keywords: ["team", "people", p.role, ...(p.isFounder ? ["founder"] : [])],
    });
  }
  for (const p of products) {
    docs.push({
      id: `product:${p.slug}`,
      kind: "product",
      title: p.name,
      url: shopUrl(`/${p.slug}`),
      summary: p.summary,
      text: [contentToPlainText(p.description), p.pricing === "free" ? "Free." : `Price: ৳${p.price}.`, p.drop ? `Part of ${p.drop.name}.` : ""].join("\n"),
      keywords: ["shop", "buy", p.type],
    });
  }
  extras.faqs.forEach((f, i) => {
    docs.push({ id: `faq:${i}`, kind: "faq", title: f.q, url: "/services", summary: f.a, text: f.a, keywords: ["faq"] });
  });

  docs.push(
    {
      id: "page:services",
      kind: "page",
      title: "Services",
      url: "/services",
      summary: `Our practices: ${practices.map((p) => p.name).join(", ")}. ${extras.advisory.text}`,
      text: [...extras.process.map((s) => `${s.title}: ${s.text}`), `${extras.advisory.title}: ${extras.advisory.text}`].join("\n"),
      keywords: ["services", "process", "advisory", "consulting", "audit"],
    },
    {
      id: "page:contact",
      kind: "page",
      title: "Start a project",
      url: "/contact",
      summary: "Send a short project brief. We reply ourselves, with a fixed quote after a discovery call.",
      text: `Contact ${SITE.name} at ${SITE.email}. Based in ${SITE.location.city}, ${SITE.location.country}, working with clients worldwide.`,
      keywords: ["contact", "quote", "brief", "email", "hire", "start"],
    },
    {
      id: "page:about",
      kind: "page",
      title: `About ${SITE.name}`,
      url: "/about",
      summary: SITE.description,
      text: `${SITE.tagline} Founded by ${SITE.founder.name}. Based in ${SITE.location.city}, ${SITE.location.country}.`,
      keywords: ["about", "studio", "founder", "story", "location"],
    },
    {
      id: "page:work",
      kind: "page",
      title: "Work",
      url: "/work",
      summary: "Case studies of products, stores and sites we have built.",
      text: projects.map((p) => p.title).join(", "),
      keywords: ["portfolio", "case studies", "projects"],
    },
    {
      id: "page:careers",
      kind: "page",
      title: "Careers",
      url: "/careers",
      summary: jobs.length ? `Open roles: ${jobs.map((j) => j.title).join(", ")}.` : "No open roles right now; general applications are welcome.",
      text: "Apply for an open role or send a general application.",
      keywords: ["jobs", "hiring", "careers", "apply", "work with us"],
    },
    {
      id: "page:team",
      kind: "page",
      title: "Team",
      url: "/team",
      summary: `The people behind ${SITE.name}.`,
      text: `${SITE.founder.name}, ${SITE.founder.role}.`,
      keywords: ["team", "people", "founder"],
    },
    {
      id: "page:pay",
      kind: "page",
      title: "Pay an invoice",
      url: "/pay",
      summary: "How to pay an invoice and upload proof of payment.",
      text: "Look up your invoice reference to see the ways to pay.",
      keywords: ["pay", "invoice", "payment", "bkash", "wise", "bank"],
    },
    {
      id: "page:privacy",
      kind: "page",
      title: "Privacy",
      url: "/privacy",
      summary: "What we collect and why.",
      text: "How the site handles personal data.",
      keywords: ["privacy", "data", "gdpr", "cookies"],
    },
  );
  if (shopOn) {
    docs.push({
      id: "page:shop",
      kind: "page",
      title: `${SITE.name} shop`,
      url: shopUrl("/"),
      summary: "Our own goods, released in Drops. Cash on delivery in Bangladesh.",
      text: products.map((p) => p.name).join(", "),
      keywords: ["shop", "store", "buy", "merch", "drops"],
    });
  }
  return docs;
}

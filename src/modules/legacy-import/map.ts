/**
 * Legacy Firestore -> new tables. Builds a plan of rows; nothing here touches a database.
 *
 * Rules (Phase 11):
 * - Never duplicate: every planned row carries a match key (slug, title, email, source id...).
 * - Never invent: testimonials keep the client's words, name, role and company exactly as stored;
 *   unverified outcome figures (project `metrics`, numeric `results`) are left out, as in the seed.
 * - Samples from the legacy "seed sample data" button (picsum images, example.com reviewers)
 *   are skipped.
 * - Rows that are new to the rebuild arrive as drafts (projects also `needs_review`) so the owner
 *   publishes them; `publishNew` publishes what was public on the legacy site instead.
 * - Passwords never leave Firestore (stripped in normalize.ts). Portal clients get a fresh
 *   Better Auth invite (see docs/LAUNCH-RUNBOOK.md); no password is imported.
 */
import type { ImageRef } from "@/lib/db/schema";
import {
  bool,
  iso,
  norm,
  slugify,
  str,
  strArr,
  toImageRef,
  toMinor,
  type ImageProbe,
  type LegacyDoc,
  type LegacyDump,
} from "./normalize";

export type Status = "draft" | "published" | "archived";

export type PlannedProject = {
  legacyId: string;
  slug: string;
  title: string;
  row: {
    slug: string;
    title: string;
    client: string;
    practice: string;
    industry: string;
    summary: string;
    body: string;
    stack: string[];
    tags: string[];
    image: ImageRef | null;
    liveUrl: string | null;
    featured: boolean;
    needsReview: boolean;
    sortOrder: number;
    status: Status;
    publishedAt: Date | null;
  };
};

export type PlannedPost = {
  legacyId: string;
  row: {
    slug: string;
    title: string;
    excerpt: string;
    practice: string;
    tags: string[];
    body: string;
    cover: ImageRef | null;
    author: string;
    readMinutes: number;
    publishedOn: string | null;
    status: Status;
    publishedAt: Date | null;
  };
};

export type PlannedLog = {
  legacyId: string;
  row: {
    slug: string;
    type: "photo" | "video" | "text" | "audio";
    title: string;
    caption: string;
    postedAt: Date;
    media: ImageRef | null;
    src: string | null;
    tags: string[];
    featured: boolean;
    status: Status;
    publishedAt: Date | null;
  };
};

export type PlannedTestimonial = {
  legacyId: string;
  row: {
    quote: string;
    name: string;
    role: string;
    company: string;
    country: string;
    project: string;
    rating: number | null;
    verified: boolean;
    contactEmail: string | null;
    source: string;
    featured: boolean;
    sortOrder: number;
    status: Status;
    givenAt: Date | null;
    publishedAt: Date | null;
  };
};

export type PlannedClient = {
  legacyId: string;
  row: { name: string; company: string; email: string; phone: string; country: string; address: string; notes: string };
};

export type PlannedInvoice = {
  legacyId: string;
  clientLegacyId: string;
  /** Legacy status, as stored. */
  legacyStatus: string;
  row: {
    number: string;
    title: string;
    currency: "USD" | "BDT";
    status: "draft" | "paid" | "void";
    issueDate: string;
    dueDate: string;
    subtotalMinor: number;
    totalMinor: number;
    notes: string;
    voidReason: string;
    voidedAt: Date | null;
  };
  items: { description: string; quantity: number; unitMinor: number; amountMinor: number; sortOrder: number }[];
  /** Set when the legacy portal marked it paid: becomes one `payments` row recorded by the owner. */
  paid: { receivedOn: string; reference: string } | null;
};

export type PlannedInquiry = {
  legacyId: string;
  row: {
    ref: string;
    type: "general";
    source: "form";
    status: "new" | "contacted";
    name: string;
    email: string;
    company: string;
    message: string;
    details: Record<string, unknown>;
    createdAt: Date;
    archivedAt: Date | null;
  };
  notes: { body: string; createdAt: Date }[];
};

export type PlannedArchive = { collection: string; sourceId: string; data: Record<string, unknown>; mappedTo: string | null };

export type Skip = { collection: string; id: string; reason: string };

export type Plan = {
  projects: PlannedProject[];
  posts: PlannedPost[];
  logPosts: PlannedLog[];
  testimonials: PlannedTestimonial[];
  clients: PlannedClient[];
  invoices: PlannedInvoice[];
  inquiries: PlannedInquiry[];
  socials: { label: string; href: string }[];
  archive: PlannedArchive[];
  skipped: Skip[];
  /** Collections that were read, with their document counts. */
  read: Record<string, number>;
};

export type MapOptions = { cloud: string; probe?: ImageProbe; publishNew?: boolean };

// ---------------------------------------------------------------- samples

/** Titles created by the legacy "seed sample data" button (lib/firestore.js seedSampleData). */
const SAMPLE_PROJECT_TITLES = new Set(
  [
    "Shopify Fashion Store Redesign",
    "WooCommerce Multi-Product Site",
    "Meta Ads — 4.2x ROAS Campaign",
    "Google Ads $50K/mo Management",
    "Messify — Mess Management App",
    "Wishpr — Anonymous Messaging",
  ].map(norm),
);

export function isSampleProject(d: Record<string, unknown>): boolean {
  return SAMPLE_PROJECT_TITLES.has(norm(str(d.title))) || /picsum\.photos/.test(str(d.thumbnailUrl));
}

export function isSampleReview(d: Record<string, unknown>): boolean {
  return /@example\.(com|org|net)$/i.test(str(d.email).trim());
}

// ---------------------------------------------------------------- projects

/** Legacy category/tags -> practice slug (src/modules/services/content.ts). */
export function practiceFor(d: Record<string, unknown>): string {
  const cat = norm(str(d.category));
  const hay = norm([str(d.title), ...strArr(d.tags)].join(" "));
  if (cat === "marketing") return "growth-marketing";
  if (cat === "web app" || cat === "custom built") return "product-engineering";
  if (/shopify|e commerce|ecommerce|woocommerce|store/.test(hay)) return "commerce-engineering";
  return "websites-platforms";
}

/** "LouLou – Undergarments Shopify Store" -> "LouLou". No separator: no client name (never guessed). */
export function clientFromTitle(title: string): string {
  const m = title.split(/\s[–—-]\s/);
  return m.length > 1 ? m[0].trim() : "";
}

/** A live link worth showing: https only, never a Shopify dev/preview store (*.myshopify.com). */
export function publicLiveUrl(v: unknown): string | null {
  const url = str(v).trim();
  if (!/^https:\/\/[^\s/]+/.test(url)) return null;
  try {
    return new URL(url).hostname.endsWith(".myshopify.com") ? null : url;
  } catch {
    return null;
  }
}

function projectBody(d: Record<string, unknown>): string {
  const parts: string[] = [];
  const full = str(d.fullDescription).trim();
  if (full) parts.push(full);
  const challenge = str(d.challenge).trim();
  if (challenge) parts.push(`## The challenge\n\n${challenge}`);
  const solution = str(d.solution).trim();
  if (solution) parts.push(`## What we did\n\n${solution}`);
  // Outcome text is kept only when it states no figure: figures were never verified.
  const results = str(d.results).trim();
  if (results && !/\d/.test(results)) parts.push(`## The result\n\n${results}`);
  return parts.join("\n\n");
}

async function mapProjects(docs: LegacyDoc[], o: MapOptions, skipped: Skip[]): Promise<PlannedProject[]> {
  const out: PlannedProject[] = [];
  for (const { id, data: d } of docs) {
    const title = str(d.title).trim();
    if (!title) {
      skipped.push({ collection: "projects", id, reason: "no title" });
      continue;
    }
    if (isSampleProject(d)) {
      skipped.push({ collection: "projects", id, reason: "legacy sample data" });
      continue;
    }
    const slug = str(d.slug).trim() || slugify(title);
    const live = d.active !== false;
    const publish = Boolean(o.publishNew) && live;
    const image = await toImageRef(d.thumbnailUrl, `${title}, home page`, o.cloud, o.probe);
    out.push({
      legacyId: id,
      slug,
      title,
      row: {
        slug,
        title,
        client: clientFromTitle(title),
        practice: practiceFor(d),
        industry: "",
        summary: str(d.description).trim(),
        body: projectBody(d),
        stack: [],
        tags: strArr(d.tags),
        image,
        liveUrl: publicLiveUrl(d.liveUrl),
        featured: bool(d.featured),
        needsReview: true,
        sortOrder: Number(d.order) || 0,
        status: publish ? "published" : "draft",
        publishedAt: publish ? new Date() : null,
      },
    });
  }
  return out;
}

// ---------------------------------------------------------------- posts (blog_posts)

type LegacyBlock = { type?: string; level?: number; content?: unknown; items?: unknown; text?: unknown };

/** Legacy editor blocks -> the markdown subset rendered by src/lib/markdown.ts. */
export function legacyBlocksToMarkdown(blocks: unknown): string {
  if (!Array.isArray(blocks)) return "";
  const out: string[] = [];
  for (const b of blocks as LegacyBlock[]) {
    const text = str(b.content ?? b.text).trim();
    switch (b.type) {
      case "heading":
        if (text) out.push(`${(b.level ?? 2) >= 3 ? "###" : "##"} ${text}`);
        break;
      case "quote":
      case "blockquote":
        if (text) out.push(`> ${text.replace(/\n+/g, " ")}`);
        break;
      case "bulletList":
      case "orderedList": {
        const items = Array.isArray(b.items) ? strArr(b.items) : text.split(/\n+/).map((s) => s.replace(/^[-*•]\s*/, "").trim()).filter(Boolean);
        if (items.length) out.push(items.map((i, n) => (b.type === "orderedList" ? `${n + 1}. ${i}` : `- ${i}`)).join("\n"));
        break;
      }
      default:
        if (text) out.push(text);
    }
  }
  return out.join("\n\n");
}

async function mapPosts(docs: LegacyDoc[], o: MapOptions, skipped: Skip[]): Promise<PlannedPost[]> {
  const out: PlannedPost[] = [];
  for (const { id, data: d } of docs) {
    const title = str(d.title).trim();
    if (!title) {
      skipped.push({ collection: "blog_posts", id, reason: "no title" });
      continue;
    }
    const live = str(d.status) === "published";
    const publish = Boolean(o.publishNew) && live;
    const published = iso(d.publishedAt) ?? iso(d.createdAt);
    out.push({
      legacyId: id,
      row: {
        slug: str(d.slug).trim() || slugify(title),
        title,
        excerpt: str(d.excerpt).trim(),
        practice: "websites-platforms",
        tags: strArr(d.tags),
        body: legacyBlocksToMarkdown(d.blocks),
        cover: await toImageRef(d.coverImage, title, o.cloud, o.probe),
        author: "shakil",
        readMinutes: Math.max(0, Math.min(60, Number.parseInt(str(d.readTime), 10) || 0)),
        publishedOn: published ? published.slice(0, 10) : null,
        status: publish ? "published" : "draft",
        publishedAt: publish && published ? new Date(published) : null,
      },
    });
  }
  return out;
}

// ---------------------------------------------------------------- log posts (logPosts)

const LOG_TYPES = new Set(["photo", "video", "text", "audio"]);

async function mapLogPosts(docs: LegacyDoc[], o: MapOptions, skipped: Skip[]): Promise<PlannedLog[]> {
  const out: PlannedLog[] = [];
  for (const { id, data: d } of docs) {
    const type = LOG_TYPES.has(str(d.type)) ? (str(d.type) as PlannedLog["row"]["type"]) : null;
    if (!type) {
      skipped.push({ collection: "logPosts", id, reason: `unknown type "${str(d.type)}"` });
      continue;
    }
    const title = str(d.title).trim();
    const caption = str(d.description).trim();
    const postedAt = new Date(iso(d.post_date) ?? iso(d.created_at) ?? Date.now());
    const mediaUrl = type === "photo" ? d.media_url : d.media_thumbnail;
    const live = d.published === true;
    const publish = Boolean(o.publishNew) && live;
    out.push({
      legacyId: id,
      row: {
        slug: id,
        type,
        title,
        caption,
        postedAt,
        media: type === "photo" || type === "video" ? await toImageRef(mediaUrl, title || caption.slice(0, 120), o.cloud, o.probe) : null,
        src: type === "video" || type === "audio" ? str(d.media_url).trim() || null : null,
        tags: strArr(d.tags).slice(0, 8),
        featured: bool(d.featured),
        status: publish ? "published" : "draft",
        publishedAt: publish ? postedAt : null,
      },
    });
  }
  return out;
}

// ---------------------------------------------------------------- testimonials (reviews*)

function mapTestimonials(dump: LegacyDump, skipped: Skip[]): PlannedTestimonial[] {
  const sources: [string, Status][] = [
    ["reviews", "published"],
    ["reviews_pending", "draft"],
    ["reviews_rejected", "archived"],
  ];
  const seen = new Set<string>();
  const out: PlannedTestimonial[] = [];
  for (const [collection, status] of sources) {
    const docs = [...(dump[collection] ?? [])].sort((a, b) =>
      (iso(b.data.approvedAt) ?? iso(b.data.submittedAt) ?? "").localeCompare(iso(a.data.approvedAt) ?? iso(a.data.submittedAt) ?? ""),
    );
    for (const { id, data: d } of docs) {
      // Exactly as stored: the words and names are never trimmed, corrected or rewritten.
      const quote = str(d.text ?? d.review ?? d.message);
      const name = str(d.name);
      if (!quote.trim() || !name.trim()) {
        skipped.push({ collection, id, reason: "no text or no name" });
        continue;
      }
      if (isSampleReview(d)) {
        skipped.push({ collection, id, reason: "legacy sample data" });
        continue;
      }
      const key = `${norm(name)}|${norm(quote)}`;
      if (seen.has(key)) {
        skipped.push({ collection, id, reason: "duplicate of another review (same name and words)" });
        continue;
      }
      seen.add(key);
      const rating = Number(d.rating);
      const given = iso(d.submittedAt) ?? iso(d.approvedAt);
      out.push({
        legacyId: id,
        row: {
          quote,
          name,
          role: str(d.role ?? d.position ?? d.title),
          company: str(d.company),
          country: str(d.country),
          project: str(d.service),
          rating: Number.isInteger(rating) && rating >= 1 && rating <= 5 ? rating : null,
          verified: bool(d.verified),
          contactEmail: str(d.email).trim().toLowerCase() || null,
          source: `legacy:${collection}/${id}`,
          featured: false,
          sortOrder: out.length + 1,
          status,
          givenAt: given ? new Date(given) : null,
          publishedAt: status === "published" ? new Date(iso(d.approvedAt) ?? given ?? Date.now()) : null,
        },
      });
    }
  }
  return out;
}

// ---------------------------------------------------------------- clients and invoices

function mapClients(docs: LegacyDoc[], skipped: Skip[]): PlannedClient[] {
  const out: PlannedClient[] = [];
  for (const { id, data: d } of docs) {
    const email = str(d.email).trim().toLowerCase();
    const name = str(d.name ?? d.fullName ?? d.username).trim();
    if (!email || !email.includes("@")) {
      skipped.push({ collection: "clients", id, reason: "no email (clients need a billing email)" });
      continue;
    }
    const notes = [str(d.notes), str(d.internalNotes)].map((s) => s.trim()).filter(Boolean);
    if (str(d.username)) notes.push(`Legacy portal username: ${str(d.username)}`);
    out.push({
      legacyId: id,
      row: {
        name: name || email,
        company: str(d.company ?? d.business).trim(),
        email,
        phone: str(d.phone ?? d.whatsapp).trim(),
        country: str(d.country).trim(),
        address: str(d.address).trim(),
        notes: notes.join("\n"),
      },
    });
  }
  return out;
}

const day = (v: unknown, fallback: string) => (iso(v) ?? fallback).slice(0, 10);

function mapInvoices(docs: LegacyDoc[], skipped: Skip[]): PlannedInvoice[] {
  const out: PlannedInvoice[] = [];
  for (const { id, data: d } of docs) {
    const clientLegacyId = str(d.clientId);
    if (!clientLegacyId) {
      skipped.push({ collection: "portal_invoices", id, reason: "no client" });
      continue;
    }
    const currency: "USD" | "BDT" = /bdt|৳|taka|\btk\b/i.test(str(d.currency)) ? "BDT" : "USD";
    const rawItems = Array.isArray(d.items) ? (d.items as Record<string, unknown>[]) : [];
    const items = rawItems
      .map((it, i) => {
        const qty = Number(it.quantity ?? it.qty ?? 1) || 1;
        const unit = toMinor(it.rate ?? it.price ?? it.unitPrice ?? it.amount);
        if (unit == null) return null;
        const amount = toMinor(it.amount) ?? Math.round(unit * qty);
        return {
          description: str(it.description ?? it.name ?? it.title).trim() || "Item",
          quantity: Math.max(1, Math.round(qty * 100)),
          unitMinor: unit,
          amountMinor: amount,
          sortOrder: i + 1,
        };
      })
      .filter((x): x is NonNullable<typeof x> => x !== null);
    const amount = toMinor(d.amount ?? d.total);
    const total = amount ?? items.reduce((s, i) => s + i.amountMinor, 0);
    if (!total) {
      skipped.push({ collection: "portal_invoices", id, reason: "no amount" });
      continue;
    }
    const title = str(d.title ?? d.description ?? d.projectName).trim();
    if (!items.length) items.push({ description: title || "Services", quantity: 100, unitMinor: total, amountMinor: total, sortOrder: 1 });
    const legacyStatus = str(d.status).trim() || "Unknown";
    const s = norm(legacyStatus);
    const status = s === "paid" ? "paid" : s === "cancelled" || s === "canceled" || s === "void" ? "void" : "draft";
    const created = iso(d.createdAt) ?? new Date().toISOString();
    const issueDate = day(d.issueDate ?? d.date ?? d.createdAt, created);
    const number = `LEG-${str(d.invoiceNumber ?? d.number).trim().replace(/[^A-Za-z0-9-]/g, "") || id.slice(0, 8)}`;
    out.push({
      legacyId: id,
      clientLegacyId,
      legacyStatus,
      row: {
        number,
        title,
        currency,
        status,
        issueDate,
        dueDate: day(d.dueDate, issueDate),
        subtotalMinor: items.reduce((sum, i) => sum + i.amountMinor, 0) || total,
        totalMinor: total,
        notes: [str(d.notes).trim(), `Imported from the legacy client portal (status there: ${legacyStatus}).`].filter(Boolean).join("\n\n"),
        voidReason: status === "void" ? `Cancelled in the legacy portal (${legacyStatus}).` : "",
        voidedAt: status === "void" ? new Date(iso(d.updatedAt) ?? created) : null,
      },
      items,
      paid: status === "paid" ? { receivedOn: day(d.paidAt ?? d.paidDate ?? d.updatedAt, issueDate), reference: `legacy:${id}` } : null,
    });
  }
  return out;
}

// ---------------------------------------------------------------- inquiries (messages*)

function mapInquiries(dump: LegacyDump, skipped: Skip[]): PlannedInquiry[] {
  const out: PlannedInquiry[] = [];
  for (const collection of ["messages", "messages_archived"]) {
    for (const { id, data: d } of dump[collection] ?? []) {
      const email = str(d.email).trim().toLowerCase();
      const name = str(d.name).trim();
      const message = str(d.message ?? d.text ?? d.body).trim();
      if (!email && !message) {
        skipped.push({ collection, id, reason: "empty message" });
        continue;
      }
      const subject = str(d.subject).trim();
      const replies = Array.isArray(d.replies) ? (d.replies as Record<string, unknown>[]) : [];
      const created = new Date(iso(d.createdAt) ?? iso(d.archivedAt) ?? Date.now());
      out.push({
        legacyId: id,
        row: {
          ref: `LG-${id}`,
          type: "general",
          source: "form",
          status: replies.length ? "contacted" : "new",
          name: name || email || "Unknown sender",
          email: email || "unknown@invalid",
          company: str(d.company).trim(),
          message: subject ? `${subject}\n\n${message}` : message,
          details: {
            legacy: {
              collection,
              id,
              ...(str(d.phone ?? d.whatsapp) ? { phone: str(d.phone ?? d.whatsapp) } : {}),
              ...(str(d.service ?? d.budget) ? { topic: str(d.service ?? d.budget) } : {}),
              read: bool(d.read),
            },
          },
          createdAt: created,
          archivedAt: collection === "messages_archived" ? new Date(iso(d.archivedAt) ?? created.toISOString()) : null,
        },
        notes: replies
          .map((r) => ({ text: str(r.text).trim(), at: iso(r.sentAt) }))
          .filter((r) => r.text)
          .map((r) => ({ body: `Reply sent from the legacy site:\n\n${r.text}`, createdAt: new Date(r.at ?? created.toISOString()) })),
      });
    }
  }
  return out;
}

// ---------------------------------------------------------------- settings

const SOCIAL_KEYS: [string, string][] = [
  ["linkedin", "LinkedIn"],
  ["instagram", "Instagram"],
  ["twitter", "X"],
  ["facebook", "Facebook"],
  ["tiktok", "TikTok"],
  ["github", "GitHub"],
  ["youtube", "YouTube"],
];

function mapSocials(dump: LegacyDump): { label: string; href: string }[] {
  const contact = (dump.portfolio ?? []).find((d) => d.id === "contact")?.data;
  if (!contact) return [];
  const out: { label: string; href: string }[] = [];
  for (const [key, label] of SOCIAL_KEYS) {
    const href = str(contact[key]).trim();
    const shown = contact[`show${key[0].toUpperCase()}${key.slice(1)}`] !== false;
    if (shown && /^https:\/\/\S+$/.test(href)) out.push({ label, href });
  }
  return out;
}

// ---------------------------------------------------------------- archive

/** Collections that have a table of their own above (their raw docs are archived too). */
const MAPPED: Record<string, string> = {
  projects: "projects",
  blog_posts: "posts",
  logPosts: "log_posts",
  reviews: "testimonials",
  reviews_pending: "testimonials",
  reviews_rejected: "testimonials",
  clients: "clients",
  portal_invoices: "invoices",
  messages: "inquiries",
  messages_archived: "inquiries",
};

/** Never archived: operational noise. */
const IGNORED = new Set(["rate_limits"]);

// ---------------------------------------------------------------- plan

export async function buildPlan(dump: LegacyDump, o: MapOptions): Promise<Plan> {
  const skipped: Skip[] = [];
  const plan: Plan = {
    projects: await mapProjects(dump.projects ?? [], o, skipped),
    posts: await mapPosts(dump.blog_posts ?? [], o, skipped),
    logPosts: await mapLogPosts(dump.logPosts ?? [], o, skipped),
    testimonials: mapTestimonials(dump, skipped),
    clients: mapClients(dump.clients ?? [], skipped),
    invoices: mapInvoices(dump.portal_invoices ?? [], skipped),
    inquiries: mapInquiries(dump, skipped),
    socials: mapSocials(dump),
    archive: [],
    skipped,
    read: Object.fromEntries(Object.entries(dump).map(([k, v]) => [k, v.length])),
  };
  for (const [collection, docs] of Object.entries(dump)) {
    if (IGNORED.has(collection)) continue;
    for (const d of docs) plan.archive.push({ collection, sourceId: d.id, data: d.data, mappedTo: MAPPED[collection] ?? null });
  }
  return plan;
}

/**
 * Concept projects: studio explorations, one per practice, that show how we would approach a
 * brief. None is a client project: each has no client, no live link and no outcome figures, and
 * its copy says it is a studio exploration. The "Concept" tag marks them in the admin only; no
 * public page shows the word "concept" (owner, 2026-12-22), and their slugs are plain.
 * Covers are sample photos (src/modules/media/samples.ts) until the owner adds real visuals.
 */
import { SAMPLE_PHOTOS, sampleImage } from "@/modules/media/samples";
import { withProjectDefaults, type Project, type ProjectSeed } from "./types";

export const CONCEPT_TAG = "Concept";

/** A studio exploration, not a client project. Marked by its "Concept" tag (admin only), so the admin can set or clear it. */
export function isConcept(p: Pick<Project, "tags">): boolean {
  return p.tags.some((t) => t.trim().toLowerCase() === CONCEPT_TAG.toLowerCase());
}

const CONCEPT_SEEDS: ProjectSeed[] = [
  {
    slug: "warehouse-operations-platform",
    title: "Warehouse operations platform",
    client: "",
    practice: "websites-platforms",
    industry: "Logistics",
    summary: "One screen for inbound, picking and dispatch, built for the people on the warehouse floor.",
    body: [
      "A studio exploration. A mid-size 3PL runs its floor from spreadsheets, a scanner app and a group chat. Shift leads spend the first hour of every shift working out what came in overnight and what has to leave today.",
      "We sketched a single operations platform: a live board of inbound deliveries, pick waves and outbound trucks, with each order's status coming straight from the scanners. Supervisors re-plan a wave by dragging orders between pickers, and exceptions such as short picks or damaged stock land in one queue with the order, bay and photo attached.",
      "It is a web app first, designed for the big screen in the office and the handheld on the floor. Roles keep pricing and client data away from floor staff, and every change is logged so a missed cut-off can be traced back to the step that caused it.",
    ],
    stack: ["Next.js", "TypeScript", "Postgres", "Barcode scanning"],
    tags: [CONCEPT_TAG, "Operations platform", "Dashboards", "Role-based access"],
    image: sampleImage(SAMPLE_PHOTOS.warehouse),
    liveUrl: null,
    featured: true,
    order: 101,
  },
  {
    slug: "homeware-storefront",
    title: "Homeware storefront",
    client: "",
    practice: "commerce-engineering",
    industry: "Home & living",
    summary: "A calm, fast store for a small ceramics brand, where every piece is one of a kind.",
    body: [
      "A studio exploration. A studio potter sells handmade vases and tableware. No two pieces match, and stock is often a single item, so a generic theme with sizes and quantities fights the product at every step.",
      "We designed a storefront around single pieces: large photography, the maker's notes on each glaze, and a gentle hold on an item while someone checks out, so two buyers are never charged for one vase. Collections follow kiln firings, which gives returning customers a reason to come back on launch day.",
      "Pages are built to load fast on a phone with heavy imagery, checkout stays on the platform the brand already trusts, and the owner can publish a new firing from the admin in an afternoon.",
    ],
    stack: ["Headless commerce", "Next.js", "Image CDN"],
    tags: [CONCEPT_TAG, "E-commerce", "Product pages", "Performance"],
    image: sampleImage(SAMPLE_PHOTOS.homeware),
    liveUrl: null,
    featured: true,
    order: 102,
  },
  {
    slug: "support-inbox-triage",
    title: "Support inbox triage with AI",
    client: "",
    practice: "ai-automation",
    industry: "Software",
    summary: "Sorts, tags and drafts replies for a busy support inbox, with a person approving every send.",
    body: [
      "A studio exploration. A small software team answers support from one shared inbox. Billing questions, bug reports and how-to emails arrive mixed together, and urgent ones wait behind the easy ones.",
      "We planned an assistant that reads each new message, tags its topic and urgency, links it to the customer's account, and drafts a reply from the team's own help articles. Nothing is sent on its own: an agent reviews the draft, edits it and sends it, and every suggestion shows the sources it used.",
      "Sensitive details are masked before any text reaches a model, the team can switch the assistant off per topic, and weekly reports show which questions keep coming back so the help centre can fix them at the source.",
    ],
    stack: ["LLM API", "Retrieval", "Help desk integration", "TypeScript"],
    tags: [CONCEPT_TAG, "AI assistant", "Workflow automation", "Human in the loop"],
    image: sampleImage(SAMPLE_PHOTOS.support),
    liveUrl: null,
    featured: true,
    order: 103,
  },
  {
    slug: "courier-delivery-app",
    title: "Courier delivery app",
    client: "",
    practice: "product-engineering",
    industry: "Delivery",
    summary: "A driver app for same-day couriers: the day's route, proof of delivery and live updates to customers.",
    body: [
      "A studio exploration. A city courier company runs same-day deliveries with paper manifests and phone calls. Customers ring the office to ask where their parcel is, and failed drops are only discovered at the end of the day.",
      "We designed a driver app around the route: stops in order, one tap to navigate, a barcode scan at pickup and a photo or signature at the door. Customers get a live link with an arrival window, and failed attempts are flagged to the office straight away with the reason.",
      "The app keeps working with a weak signal and syncs when it can, and big buttons and high contrast make it usable in a moving van in daylight. A small web console lets dispatch move stops between drivers during the day.",
    ],
    stack: ["React Native", "TypeScript", "Maps API", "Offline sync"],
    tags: [CONCEPT_TAG, "Mobile app", "Logistics", "Offline-first"],
    image: sampleImage(SAMPLE_PHOTOS.courier),
    liveUrl: null,
    featured: true,
    order: 104,
  },
  {
    slug: "coffee-roaster-brand",
    title: "Coffee roaster brand and launch site",
    client: "",
    practice: "creative-studio",
    industry: "Food & drink",
    summary: "Identity, packaging and a launch site for a small-batch roaster moving from market stall to online orders.",
    body: [
      "A studio exploration. A roaster who sells at weekend markets wants to take orders online. The coffee is good, but the bags, the stall and the social posts all look different, and nothing tells a first-time buyer what makes it special.",
      "We explored an identity built from the roast itself: a warm, limited palette, a wordmark that sits well on a kraft bag, and a simple label system where each origin gets its own colour and tasting notes. The same system carries into the market stall, the bags and the website.",
      "The launch site keeps to a few pages: the current roasts, how to brew them, and a subscription for regulars. Product photography and short videos come from one shoot plan, so the brand looks the same in every place it shows up.",
    ],
    stack: ["Brand identity", "Packaging", "Art direction", "Website"],
    tags: [CONCEPT_TAG, "Branding", "Packaging", "Launch"],
    image: sampleImage(SAMPLE_PHOTOS.roaster),
    liveUrl: null,
    featured: true,
    order: 105,
  },
  {
    slug: "lifecycle-growth-program",
    title: "Lifecycle growth for a subscription brand",
    client: "",
    practice: "growth-marketing",
    industry: "Subscriptions",
    summary: "Tracking, a retention dashboard and lifecycle emails for a subscription box that loses customers after the first order.",
    body: [
      "A studio exploration. A subscription box brand spends most of its budget on ads that win first orders, but many customers cancel before the second box. The team cannot see where in the journey people leave, so every fix is a guess.",
      "We planned the groundwork first: clean event tracking from first visit to cancellation, and a retention dashboard the team reads every week, split by the channel and offer each customer came in on. Only then the lifecycle emails: a welcome series that sets expectations, a nudge before each renewal, and a pause option offered before a cancel.",
      "Each change ships as a test with a holdout group, so the team learns what actually moves retention instead of reading averages. The dashboard and email flows run on tools the brand already pays for.",
    ],
    stack: ["Analytics", "Event tracking", "Email automation", "Dashboards"],
    tags: [CONCEPT_TAG, "Retention", "Lifecycle email", "Analytics"],
    image: sampleImage(SAMPLE_PHOTOS.analytics),
    liveUrl: null,
    featured: true,
    order: 106,
  },
];

export const CONCEPT_PROJECTS: Project[] = CONCEPT_SEEDS.map(withProjectDefaults);

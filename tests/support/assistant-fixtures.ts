import { buildIndex, type AssistantDoc } from "@/modules/assistant/search";

/** A tiny site for assistant tests: real-looking pages, one price the model may repeat. */
export const DOCS: AssistantDoc[] = [
  {
    id: "service:saas",
    kind: "service",
    title: "SaaS product development",
    url: "/services/saas",
    summary: "We design and build SaaS products from first release to scale.",
    text: "Multi-tenant SaaS apps with billing, dashboards and admin tools. Discovery workshops start at $2,500.",
    keywords: ["saas", "web app", "subscription"],
  },
  {
    id: "service:mobile",
    kind: "service",
    title: "Mobile apps",
    url: "/services/mobile",
    summary: "Native and cross-platform mobile apps for iOS and Android.",
    text: "We ship React Native and Swift apps with offline sync and push notifications.",
    keywords: ["ios", "android", "react native"],
  },
  {
    id: "project:ledger",
    kind: "project",
    title: "Ledger: a SaaS for small shops",
    url: "/work/ledger",
    summary: "Inventory and billing SaaS for retail shops in Dhaka.",
    text: "We built the subscription billing, the stock dashboard and the mobile scanner app.",
    keywords: ["saas", "retail", "billing"],
  },
  {
    id: "job:designer",
    kind: "job",
    title: "Product designer (remote)",
    url: "/careers/product-designer",
    summary: "We are hiring a product designer to join the studio.",
    text: "You will design web and mobile products with our engineers. Remote, full time.",
    keywords: ["hiring", "career", "job", "design"],
  },
  {
    id: "faq:timeline",
    kind: "faq",
    title: "How long does a project take?",
    url: "/services",
    summary: "Most first releases take 8 to 12 weeks.",
    text: "Timelines depend on scope; most first releases take 8 to 12 weeks after discovery.",
  },
  {
    id: "page:services",
    kind: "page",
    title: "Services",
    url: "/services",
    summary: "Everything the studio does.",
    text: "Software, design and growth services.",
  },
  {
    id: "page:contact",
    kind: "page",
    title: "Start a project",
    url: "/contact",
    summary: "Tell us about your project.",
    text: "Send a brief and we reply within two working days.",
  },
];

export const index = () => buildIndex(DOCS);

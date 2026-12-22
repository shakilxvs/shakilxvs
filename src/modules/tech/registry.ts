/**
 * The technologies the site can name: languages, frameworks, data, cloud, APIs, platforms, social
 * channels and tools. Pure data, safe on server and client. Logos are drawn from Simple Icons (CC0;
 * see icons.ts) and used only to name the technology. A brand Simple Icons no longer carries has no
 * `icon` and renders as its name alone: never a redrawn logo. The one exception is `glyph`, a plain
 * in-house mark for a social channel the studio links its own profile to (LinkedIn), so a profile
 * link reads like its neighbours.
 */

export const TECH_CATEGORIES = {
  language: "Languages",
  framework: "Frameworks",
  data: "Databases and storage",
  cloud: "Cloud and servers",
  api: "APIs and payments",
  commerce: "Commerce and CMS",
  ai: "AI and automation",
  social: "Social channels",
  marketing: "Marketing and analytics",
  design: "Design and video",
  tools: "Tools",
} as const;

export type TechCategory = keyof typeof TECH_CATEGORIES;

export type Tech = {
  /** Stable key stored in content. Simple Icons slug where there is one. */
  key: string;
  name: string;
  category: TechCategory;
  /** Simple Icons slug, when the logo exists there. */
  icon?: string;
  /** A plain monochrome mark (one 24×24 path, even-odd fill) for a channel with no `icon`. */
  glyph?: string;
  /** Other spellings people type (matched case- and punctuation-insensitively). */
  aliases?: readonly string[];
};

const t = (key: string, name: string, category: TechCategory, opts: { icon?: string | false; glyph?: string; aliases?: string[] } = {}): Tech => ({
  key,
  name,
  category,
  ...(opts.icon === false ? {} : { icon: opts.icon ?? key }),
  ...(opts.glyph ? { glyph: opts.glyph } : {}),
  ...(opts.aliases ? { aliases: opts.aliases } : {}),
});

/** LinkedIn's "in" square, drawn plainly (Simple Icons no longer carries it). */
const LINKEDIN_GLYPH =
  "M3 0h18a3 3 0 0 1 3 3v18a3 3 0 0 1-3 3H3a3 3 0 0 1-3-3V3a3 3 0 0 1 3-3zM4.75 9.25h3.5V20h-3.5zM6.5 4.25a2 2 0 1 0 0 4 2 2 0 1 0 0-4zM10.25 9.25h3.35v1.5c.6-1 1.7-1.75 3.15-1.75 2.25 0 3.5 1.45 3.5 4.2V20h-3.5v-6.15c0-1.3-.55-2-1.55-2-1.05 0-1.6.75-1.6 2.05V20h-3.35z";

export const TECH: readonly Tech[] = [
  // Languages
  t("typescript", "TypeScript", "language", { aliases: ["ts"] }),
  t("javascript", "JavaScript", "language", { aliases: ["js"] }),
  t("python", "Python", "language"),
  t("php", "PHP", "language"),
  t("go", "Go", "language", { aliases: ["golang"] }),
  t("kotlin", "Kotlin", "language"),
  t("swift", "Swift", "language"),
  t("dart", "Dart", "language"),
  // Frameworks
  t("react", "React", "framework", { aliases: ["reactjs", "react native"] }),
  t("nextdotjs", "Next.js", "framework", { aliases: ["next", "nextjs"] }),
  t("nodedotjs", "Node.js", "framework", { aliases: ["node", "nodejs"] }),
  t("vuedotjs", "Vue.js", "framework", { aliases: ["vue", "vuejs"] }),
  t("tailwindcss", "Tailwind CSS", "framework", { aliases: ["tailwind"] }),
  t("laravel", "Laravel", "framework"),
  t("django", "Django", "framework"),
  t("nestjs", "NestJS", "framework", { aliases: ["nest"] }),
  t("express", "Express", "framework", { aliases: ["expressjs"] }),
  t("flutter", "Flutter", "framework"),
  t("expo", "Expo", "framework"),
  t("android", "Android", "framework"),
  t("ios", "iOS", "framework"),
  t("vite", "Vite", "framework"),
  t("shadcnui", "shadcn/ui", "framework", { aliases: ["shadcn"] }),
  // Data
  t("postgresql", "PostgreSQL", "data", { aliases: ["postgres", "psql"] }),
  t("mysql", "MySQL", "data"),
  t("mongodb", "MongoDB", "data", { aliases: ["mongo"] }),
  t("redis", "Redis", "data"),
  t("sqlite", "SQLite", "data"),
  t("supabase", "Supabase", "data"),
  t("neon", "Neon", "data", { aliases: ["neon postgres"] }),
  t("firebase", "Firebase", "data"),
  t("prisma", "Prisma", "data"),
  t("drizzle", "Drizzle", "data", { aliases: ["drizzle orm"] }),
  t("cloudinary", "Cloudinary", "data"),
  t("googlebigquery", "BigQuery", "data", { aliases: ["google bigquery"] }),
  // Cloud and servers
  t("vercel", "Vercel", "cloud"),
  t("cloudflare", "Cloudflare", "cloud"),
  t("aws", "AWS", "cloud", { icon: false, aliases: ["amazon web services"] }),
  t("googlecloud", "Google Cloud", "cloud", { aliases: ["gcp"] }),
  t("azure", "Microsoft Azure", "cloud", { icon: false, aliases: ["azure"] }),
  t("digitalocean", "DigitalOcean", "cloud"),
  t("docker", "Docker", "cloud"),
  t("kubernetes", "Kubernetes", "cloud", { aliases: ["k8s"] }),
  t("nginx", "NGINX", "cloud"),
  t("linux", "Linux", "cloud"),
  t("github", "GitHub", "cloud"),
  t("githubactions", "GitHub Actions", "cloud"),
  // APIs and payments
  t("graphql", "GraphQL", "api"),
  t("stripe", "Stripe", "api"),
  t("paypal", "PayPal", "api"),
  t("bkash", "bKash", "api", { icon: false }),
  t("sslcommerz", "SSLCommerz", "api", { icon: false }),
  t("twilio", "Twilio", "api", { icon: false }),
  t("resend", "Resend", "api"),
  t("postman", "Postman", "api"),
  // Commerce and CMS
  t("shopify", "Shopify", "commerce"),
  t("woocommerce", "WooCommerce", "commerce"),
  t("wordpress", "WordPress", "commerce"),
  t("medusa", "Medusa", "commerce"),
  t("webflow", "Webflow", "commerce"),
  t("wix", "Wix", "commerce"),
  t("salesforce", "Salesforce", "commerce", { icon: false }),
  // AI and automation
  t("anthropic", "Anthropic", "ai"),
  t("claude", "Claude", "ai", { aliases: ["claude ai", "claude api"] }),
  t("openai", "OpenAI", "ai", { icon: false, aliases: ["chatgpt", "gpt"] }),
  t("googlegemini", "Gemini", "ai", { aliases: ["google gemini"] }),
  t("mistralai", "Mistral AI", "ai", { aliases: ["mistral"] }),
  t("huggingface", "Hugging Face", "ai"),
  t("langchain", "LangChain", "ai"),
  t("ollama", "Ollama", "ai"),
  t("n8n", "n8n", "ai"),
  t("zapier", "Zapier", "ai"),
  t("make", "Make", "ai", { aliases: ["integromat"] }),
  // Social channels
  t("facebook", "Facebook", "social"),
  t("instagram", "Instagram", "social"),
  t("tiktok", "TikTok", "social"),
  t("whatsapp", "WhatsApp", "social"),
  t("messenger", "Messenger", "social"),
  t("youtube", "YouTube", "social"),
  t("x", "X", "social", { aliases: ["twitter"] }),
  t("linkedin", "LinkedIn", "social", { icon: false, glyph: LINKEDIN_GLYPH }),
  t("threads", "Threads", "social"),
  t("pinterest", "Pinterest", "social"),
  t("telegram", "Telegram", "social"),
  t("discord", "Discord", "social"),
  t("behance", "Behance", "social"),
  t("dribbble", "Dribbble", "social"),
  t("medium", "Medium", "social"),
  t("upwork", "Upwork", "social"),
  t("fiverr", "Fiverr", "social"),
  // Marketing and analytics
  t("meta", "Meta Ads", "marketing", { aliases: ["meta", "facebook ads"] }),
  t("googleads", "Google Ads", "marketing"),
  t("googleanalytics", "Google Analytics", "marketing", { aliases: ["ga4"] }),
  t("googletagmanager", "Tag Manager", "marketing", { aliases: ["gtm", "google tag manager"] }),
  t("googlesearchconsole", "Search Console", "marketing", { aliases: ["google search console"] }),
  t("semrush", "Semrush", "marketing"),
  t("mailchimp", "Mailchimp", "marketing"),
  t("klaviyo", "Klaviyo", "marketing", { icon: false }),
  t("hubspot", "HubSpot", "marketing"),
  t("posthog", "PostHog", "marketing"),
  // Design and video
  t("figma", "Figma", "design"),
  t("framer", "Framer", "design"),
  t("sketch", "Sketch", "design"),
  t("blender", "Blender", "design"),
  t("davinciresolve", "DaVinci Resolve", "design", { aliases: ["davinci"] }),
  t("photoshop", "Photoshop", "design", { icon: false, aliases: ["adobe photoshop"] }),
  t("illustrator", "Illustrator", "design", { icon: false, aliases: ["adobe illustrator"] }),
  t("premierepro", "Premiere Pro", "design", { icon: false, aliases: ["adobe premiere", "premiere"] }),
  t("aftereffects", "After Effects", "design", { icon: false, aliases: ["adobe after effects"] }),
  t("canva", "Canva", "design", { icon: false }),
  t("capcut", "CapCut", "design", { icon: false }),
  // Tools
  t("git", "Git", "tools"),
  t("notion", "Notion", "tools"),
  t("linear", "Linear", "tools"),
  t("jira", "Jira", "tools"),
  t("trello", "Trello", "tools"),
  t("clickup", "ClickUp", "tools"),
  t("slack", "Slack", "tools", { icon: false }),
  t("zoom", "Zoom", "tools"),
  t("sentry", "Sentry", "tools"),
  t("grafana", "Grafana", "tools"),
  t("playwright", "Playwright", "tools", { icon: false }),
];

const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, "");

const INDEX: ReadonlyMap<string, Tech> = (() => {
  const m = new Map<string, Tech>();
  for (const tech of TECH) {
    for (const k of [tech.key, tech.name, ...(tech.aliases ?? [])]) {
      const n = norm(k);
      if (n && !m.has(n)) m.set(n, tech);
    }
  }
  return m;
})();

/** The technology a stored key, a display name or an alias refers to, if the site knows it. */
export function findTech(nameOrKey: string): Tech | undefined {
  return INDEX.get(norm(nameOrKey));
}

/** Resolves free text (a project's stack) into known technologies and names left as text. */
export function resolveStack(names: readonly string[]): { tech?: Tech; name: string }[] {
  const seen = new Set<string>();
  const out: { tech?: Tech; name: string }[] = [];
  for (const raw of names) {
    const name = raw.trim();
    if (!name) continue;
    const tech = findTech(name);
    const id = tech?.key ?? norm(name);
    if (seen.has(id)) continue;
    seen.add(id);
    out.push(tech ? { tech, name: tech.name } : { name });
  }
  return out;
}

/** Options for a CMS select, grouped by category in the label. */
export const TECH_OPTIONS: readonly { value: string; label: string }[] = TECH.map((x) => ({
  value: x.key,
  label: `${x.name} (${TECH_CATEGORIES[x.category].toLowerCase()})`,
}));

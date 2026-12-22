/**
 * Sections that show items from a collection (services, projects, people, posts…). The
 * section's own fields (headings, buttons, how many) are edited in the site editor; the items
 * themselves, with their pictures, are edited where they live. The inspector links there.
 * Pure data, safe in the admin bundle.
 */
export type Source = { label: string; href: string; what: string };

const S = {
  services: { label: "Services", href: "/admin/services", what: "the practices, their cards and the process steps" },
  projects: { label: "Work", href: "/admin/projects", what: "the projects, their covers and which are featured" },
  team: { label: "Team", href: "/admin/people", what: "the people, their photos and roles" },
  posts: { label: "Insights", href: "/admin/posts", what: "the articles and their cover images" },
  log: { label: "LogBook", href: "/admin/log", what: "the posts, photos, clips and voice memos" },
  logos: { label: "Logos", href: "/admin/logos", what: "the logos shown while this section has none of its own" },
  jobs: { label: "Jobs", href: "/admin/jobs", what: "the open roles" },
  forms: { label: "Forms", href: "/admin/forms", what: "the form's questions" },
  shop: { label: "Shop", href: "/admin/shop", what: "the products, Drops and their pictures" },
  settings: { label: "Settings", href: "/admin/settings", what: "the social links and contact email" },
} satisfies Record<string, Source>;

export const SECTION_SOURCES: Record<string, Source[]> = {
  "home.practices": [S.services],
  "home.work": [S.projects],
  "home.process": [S.services],
  "home.founder": [S.team],
  "home.team": [S.team],
  "home.log": [S.log],
  "home.insights": [S.posts],
  logos: [S.logos],
  "services.hero": [S.services],
  "services.models": [S.services],
  "services.process": [S.services],
  "work.grid": [S.projects],
  "about.practices": [S.services],
  "about.founder": [S.team],
  "about.team": [S.team],
  "team.directory": [S.team],
  "careers.roles": [S.jobs],
  "careers.apply": [S.forms],
  "insights.hero": [S.posts],
  "insights.list": [S.posts],
  "log.feed": [S.log],
  "shop.latest": [S.shop],
  "shop.grid": [S.shop],
  "contact.main": [S.forms],
  social_presence: [S.settings],
};

/** Section types that show the testimonials collection (managed in the editor's Testimonials panel). */
export const TESTIMONIAL_SECTIONS = new Set(["testimonial", "testimonials"]);

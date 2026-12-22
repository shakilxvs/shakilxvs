import { defineSection, type SectionDef, type SystemPageSeed } from "./types";

/** Privacy notice and terms of use: a heading block and the legal text as headed markdown parts. */
const PAGES = ["privacy", "terms"] as const;

export type LegalHeroProps = { kicker: string; title: string; lead: string; updated: string; updatedLabel: string; draftTag: string };

export const legalHero = defineSection<LegalHeroProps>({
  type: "legal.hero",
  label: "Legal heading",
  description: "Kicker, title, intro, the “last updated” date and the draft marker.",
  pages: PAGES,
  fields: [
    { key: "kicker", label: "Kicker", kind: "text", max: 60 },
    { key: "title", label: "Title", kind: "text", max: 120, required: true },
    { key: "lead", label: "Intro", kind: "textarea", max: 300, rows: 2 },
    { key: "updatedLabel", label: "“Last updated” label", kind: "text", max: 60 },
    { key: "updated", label: "Last updated (YYYY-MM-DD)", kind: "text", max: 10, placeholder: "2026-12-22" },
    { key: "draftTag", label: "Draft marker (only while sample content is on; empty hides it)", kind: "text", max: 80 },
  ],
  defaults: {
    kicker: "Legal",
    title: "Privacy notice",
    lead: "What we collect, why, and who helps us run this site. Short and plain.",
    updated: "2026-12-22",
    updatedLabel: "Last updated",
    draftTag: "Draft, needs legal review",
  },
});

export type LegalBodyProps = { label: string; parts: { heading: string; body: string; sampleOnly: boolean }[] };

export const legalBody = defineSection<LegalBodyProps>({
  type: "legal.body",
  label: "Legal text",
  description: "The text, one part per heading. Markdown: **bold**, [links](/contact), - lists.",
  pages: PAGES,
  fields: [
    { key: "label", label: "Name for screen readers", kind: "text", max: 80 },
    {
      key: "parts",
      label: "Parts",
      kind: "list",
      max: 40,
      itemLabel: "Part",
      fields: [
        { key: "heading", label: "Heading", kind: "text", max: 120, hint: "End with {#name} to make it linkable as #name." },
        { key: "body", label: "Text", kind: "markdown", max: 12000 },
        { key: "sampleOnly", label: "Only while sample content is on (a labelled slot to fill)", kind: "bool" },
      ],
    },
  ],
  defaults: { label: "Privacy notice text", parts: [] },
});

const part = (heading: string, body: string, sampleOnly = false) => ({ heading, body, sampleOnly });

const PRIVACY_PARTS = [
  part(
    "Who we are",
    "shakilxvs is a product and technology studio based in Dhaka, Bangladesh. For anything in this notice, write to [hey@shakilxvs.com](mailto:hey@shakilxvs.com).",
  ),
  part(
    "What we collect",
    [
      "- **Your project brief.** When you use the [contact form](/contact), we receive your answers: project type, scope, budget, timeline, name, email, company and message.",
      "- **Other forms.** If you apply for a role or use another form, we receive what you enter there.",
      "- **Technical data.** Like every website, our host receives your IP address, browser and the pages you request, so it can serve them.",
    ].join("\n"),
  ),
  part(
    "How we use it",
    [
      "We use your answers only to reply to you and to plan the work you asked about. We do not sell your data and we do not use it for advertising.",
      "Today, form submissions are checked and accepted, and we keep a log entry without personal data: the form name, a reference, the field names and the time. Your answers are not yet stored in a database. We will update this notice before that changes.",
    ].join("\n\n"),
  ),
  part(
    "Spam protection",
    "Forms are protected by Cloudflare Turnstile, which checks that a person is sending them. Cloudflare processes technical signals from your browser for this check. We also count recent submissions per IP address for a few minutes to stop floods; that count is kept in memory and then dropped.",
  ),
  part(
    "The site assistant {#assistant}",
    [
      "The “Ask shakilxvs” button opens an assistant that answers from the pages of this site. It loads only when you open it. What you type is sent to our server to find matching pages and, when a language model is switched on, to that model with excerpts from our pages. Nothing else about you is sent to the model: no name, email, IP address or cookie. Please don't type passwords, payment details or anything private.",
      "We may keep the questions and answers for up to 90 days (the assistant shows the exact period) to improve answers and stop abuse, next to a code made from your IP address that changes every day and cannot be turned back into it. We also count requests per IP address and per chat to limit misuse. If you send a brief from the assistant, it is handled like the contact form above. You can ask us to delete a conversation.",
    ].join("\n\n"),
  ),
  part(
    "Who helps us run the site",
    [
      "- **Vercel** hosts the site and processes request data to serve pages.",
      "- **Cloudinary** stores and serves our images. Your browser loads images from Cloudinary's servers.",
      "- **Cloudflare** runs the Turnstile check on our forms and, when the assistant uses a language model, runs that model (Workers AI).",
      "",
      "These providers may process data outside your country, under their own privacy terms.",
    ].join("\n"),
  ),
  part(
    "Cookies and storage",
    "We do not use analytics or advertising cookies. Your light or dark theme choice is saved in your browser's local storage. The assistant keeps a random chat id in your browser's session storage until you close the tab. If you sign in to the client portal, we set a cookie that keeps you signed in.",
  ),
  part(
    "Your choices",
    "You can ask what we hold about you, ask us to correct it, or ask us to delete it. Write to [hey@shakilxvs.com](mailto:hey@shakilxvs.com) and we will answer.",
  ),
  part("Changes", "If we change how we handle data, we update this page and the date at the top."),
];

const TERMS_PARTS = [
  part(
    "About these terms",
    "These terms cover your use of this website, run by shakilxvs, a studio based in Dhaka, Bangladesh. By using the site you accept them. Questions go to [hey@shakilxvs.com](mailto:hey@shakilxvs.com).",
  ),
  part(
    "Project work",
    "Sending a brief does not create a contract. Any project we take on is covered by a separate written quote or agreement, and that document wins over anything on this site.",
  ),
  part(
    "Our content",
    "Text, design and code on this site belong to shakilxvs unless stated otherwise. Screenshots and names of client projects belong to those clients and are shown as examples of our work. Please do not copy or reuse them without asking.",
  ),
  part(
    "Using the site",
    [
      "- Do not try to break, overload or get around the security of the site or its forms.",
      "- Do not send spam, harmful code or content you have no right to share.",
      "- The client portal is only for people we have invited.",
    ].join("\n"),
  ),
  part(
    "Links to other sites",
    "We link to live client sites and other pages we do not run. We are not responsible for their content or how they handle your data.",
  ),
  part(
    "No guarantees",
    "We keep the site accurate and working, but it is provided as it is. Articles and examples are general information, not advice for your specific situation.",
  ),
  part("Privacy", "How we handle your data is set out in our [privacy notice](/privacy)."),
  part("Governing law", "[Governing law and jurisdiction, to be confirmed by the studio]", true),
  part("Changes", "We may update these terms. The date at the top shows the latest version."),
];

export const defs: SectionDef[] = [legalHero, legalBody] as SectionDef[];

export const pages: SystemPageSeed[] = [
  {
    slug: "privacy",
    path: "/privacy",
    title: "Privacy notice",
    seo: {
      title: "Privacy notice",
      description: "What shakilxvs collects when you use this site or send us a brief, why, and who helps us run it.",
    },
    sections: [{ type: "legal.hero" }, { type: "legal.body", props: { label: "Privacy notice text", parts: PRIVACY_PARTS } }],
  },
  {
    slug: "terms",
    path: "/terms",
    title: "Terms of use",
    seo: {
      title: "Terms of use",
      description: "The plain terms for using the shakilxvs website. Project work is covered by its own written agreement.",
    },
    sections: [
      { type: "legal.hero", props: { title: "Terms of use", lead: "The plain rules for using this website." } },
      { type: "legal.body", props: { label: "Terms of use text", parts: TERMS_PARTS } },
    ],
  },
];

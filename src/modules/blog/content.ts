/**
 * Insights ported from the legacy blog (shakilxvs.com/blog, captured 2026-12-22).
 * Shaped like the future `posts` table; pages read it through ./queries only.
 *
 * Edited on port: unverified numbers (project counts, countries, percentages) were removed
 * from "The AI Revolution Is Here". The owner can restore them once verified.
 */
import { blocksToMarkdown } from "@/lib/markdown";
import type { Post, PostSeed } from "./types";

const SEEDS: PostSeed[] = [
  {
    slug: "cms-vs-custom-vibe-coding",
    title: "CMS vs Custom in the Vibe Coding Era",
    excerpt: "In today’s fast-paced build culture, choosing between CMS and custom isn’t about preference—it’s about speed, flexibility, and shipping faster.",
    practice: "websites-platforms",
    tags: [
      "CMS",
      "Development",
      "No-Code",
      "Web Design",
      "Startup"
    ],
    publishedAt: "2026-04-17",
    readMinutes: 2,
    cover: {
      path: "v1776414609/portfolio/media/cqdlf7mmjm8vbhxsecu7.avif",
      alt: "",
      width: 626,
      height: 417
    },
    author: "shakil",
    blocks: [
      {
        type: "h2",
        text: "The Shift: Welcome to the Vibe Coding Era"
      },
      {
        type: "p",
        text: "We’re no longer in the phase where people spend months planning before launching. Today, it’s all about speed. Build fast, test fast, and improve fast. This is what defines the vibe coding era—momentum over perfection."
      },
      {
        type: "h2",
        text: "CMS is Winning (For Most Projects)"
      },
      {
        type: "p",
        text: "CMS platforms let you launch quickly without overcomplicating things. You can update content easily, hand over control to clients, and avoid unnecessary development time. For portfolios, blogs, and business websites, CMS is often the smartest choice."
      },
      {
        type: "h2",
        text: "When Custom Still Makes Sense"
      },
      {
        type: "p",
        text: "Custom development is powerful, but it’s not always necessary. It makes sense when you’re building something complex, highly interactive, or performance-heavy. If your project has unique logic or advanced features, then custom is the right move."
      },
      {
        type: "h2",
        text: "The Real Mistake People Make"
      },
      {
        type: "p",
        text: "Most people overbuild too early. They choose custom when a simple CMS setup would have worked perfectly. This slows down the launch and adds unnecessary complexity."
      },
      {
        type: "h2",
        text: "A Smarter Approach"
      },
      {
        type: "p",
        text: "Start with a CMS. Launch quickly. Validate your idea. Once you have real users and real needs, then consider moving to a custom solution if required."
      },
      {
        type: "h2",
        text: "Final Thought"
      },
      {
        type: "p",
        text: "In this era, shipping matters more than anything. The faster you go live, the faster you learn. And that’s what actually drives success."
      }
    ]
  },
  {
    slug: "ai-revolution-changing-online-business",
    title: "The AI Revolution Is Here — And It's Changing How Businesses Are Built Online",
    excerpt: "AI isn't coming — it's already here. Here's what it actually means for your business, your website, and your customers in 2025.",
    practice: "ai-automation",
    tags: [
      "AI",
      "Digital Marketing",
      "Web Development",
      "Business Growth"
    ],
    publishedAt: "2026-03-27",
    readMinutes: 3,
    cover: {
      path: "v1774637390/portfolio/media/fofbuiyhee7xamtpudov.jpg",
      alt: "",
      width: 5120,
      height: 2880
    },
    author: "shakil",
    blocks: [
      {
        type: "p",
        text: "Every week a new AI tool drops, every headline says the same thing — \"AI will replace everything.\" But here is what is actually happening on the ground. AI isn't replacing businesses. It's separating the ones who adapt from the ones who don't."
      },
      {
        type: "h2",
        text: "What AI Is Actually Doing Right Now"
      },
      {
        type: "p",
        text: "The businesses winning right now are not the ones with the biggest budgets. They are the ones moving fastest. AI has collapsed the cost of content creation, customer support, ad copy, product descriptions, and market research to nearly zero. What used to take a team of five and three weeks now takes one person and three hours.\nThat is not a small shift. That is a fundamental change in how competitive advantage works."
      },
      {
        type: "h2",
        text: "What This Means for Your Website"
      },
      {
        type: "p",
        text: "Your website is no longer just a digital brochure. It is your 24/7 sales rep, your customer support agent, your content engine, and your conversion machine — all at once. AI tools are now being built directly into websites: chatbots that actually understand your business, product recommendation engines, dynamic pricing, personalised landing pages.\nIf your website is still static HTML with a contact form, you are already behind."
      },
      {
        type: "h2",
        text: "The Three Things Businesses Get Wrong About AI"
      },
      {
        type: "ul",
        items: [
          "They treat AI as a replacement instead of a multiplier. The best results come from humans directing AI, not AI running alone.",
          "They automate the wrong things first. Automate repetitive tasks. Keep the human touch where it builds trust — customer relationships, creative direction, strategy.",
          "They wait until it's \"ready.\" AI is not a product you deploy once. It's a capability you build incrementally. The businesses starting now will have a 12-month head start on everyone who waits."
        ]
      },
      {
        type: "h2",
        text: "What I Am Building With AI Right Now"
      },
      {
        type: "p",
        text: "Across my client projects, AI is already being used in real production environments: automated product description generation for Shopify stores, AI-assisted ad creative testing for Meta Ads, chatbots trained on client FAQs that answer routine support messages, and content pipelines that produce SEO-optimised blog posts in hours instead of weeks.\nNone of this required a massive budget. It required knowing which tools to use, how to connect them, and how to build the workflow around them."
      },
      {
        type: "h2",
        text: "What You Should Do This Week"
      },
      {
        type: "ul",
        items: [
          "Audit your biggest time sinks. Where are you or your team spending hours on repetitive tasks? That is your first AI automation target.",
          "Test one AI tool properly. Not five tools for five minutes each. Pick one — Claude, ChatGPT, Midjourney, whatever fits your use case — and spend a week learning it deeply.",
          "Ask your web developer about AI integrations. If they look at you blankly, find a different developer.",
          "Do not wait for the perfect moment. The best time to start was 12 months ago. The second best time is today."
        ]
      },
      {
        type: "p",
        text: "The AI revolution is not a future event. It is happening now, in your market, to your competitors. The question is not whether to engage with it. The question is how fast you move.\nIf you want to talk about how AI can be integrated into your website, your marketing, or your business systems — my contact page is one click away."
      }
    ]
  }
];

export const POSTS: Post[] = SEEDS.map(({ blocks, ...p }) => ({ ...p, body: blocksToMarkdown(blocks) }));

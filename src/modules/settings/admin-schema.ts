import { z } from "zod";
import { checkbox, imageRef, json, lines, required, str } from "@/modules/admin/form-data";

/**
 * Social links from the PairsField on /admin/settings (rows of {title, text}) -> SocialLink[].
 * Empty rows are dropped; a row needs a label and a full https:// (or mailto:) link.
 */
const socials = json(
  z
    .array(
      z.object({
        title: z.string().trim().max(40),
        text: z.string().trim().max(400),
      }),
    )
    .max(12, { error: "Use at most 12 links." })
    .nullable()
    .transform((a) => (a ?? []).filter((p) => p.title || p.text)),
)
  .superRefine((rows, ctx) => {
    for (const r of rows) {
      if (!r.title) ctx.addIssue({ code: "custom", message: "Each link needs a label." });
      else if (!/^(https:\/\/|mailto:)\S+$/.test(r.text))
        ctx.addIssue({
          code: "custom",
          message: `Use a full https:// link for “${r.title}”.`,
        });
    }
  })
  .transform((rows) => rows.map((r) => ({ label: r.title, href: r.text })));

/** Fields the settings form may set (the single `site_settings` row). */
export const settingsSchema = z.object({
  showPlaceholders: checkbox,
  replyWindow: str(60),
  contactEmail: z.email({ error: "Add a valid email." }).max(200),
  socials,
  seoTitle: str(70),
  seoDescription: str(200),
  showClientLogos: checkbox,
  clientLogosTitle: required("a heading for the strip", 60),
  orgName: str(80).default(""),
  orgDescription: str(300).default(""),
  sameAs: lines(12, 400).pipe(
    z.array(z.string().regex(/^https:\/\/\S+$/, { error: "Use full https:// links, one per line." })),
  ),
  shareTitle: str(90).default(""),
  shareKicker: str(40).default(""),
  shareImage: imageRef,
}).transform(({ orgName, orgDescription, sameAs, shareTitle, shareKicker, shareImage, ...rest }) => ({
  ...rest,
  seoDefaults: { orgName, orgDescription, sameAs, shareTitle, shareKicker, shareImage: shareImage ?? null },
}));

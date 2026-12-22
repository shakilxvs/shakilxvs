"use server";

import { and, eq, ne } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireRole } from "@/lib/auth/guard";
import { getDb } from "@/lib/db";
import { people, type PendingProfile } from "@/lib/db/schema";
import { slugify } from "@/lib/markdown";
import { audit } from "@/modules/audit";
import { lines } from "@/modules/admin/form-data";
import { fail, ok, zodFail, type ActionState } from "@/modules/admin/state";
import { parseCloudinaryUrl } from "@/modules/media/cloudinary";
import { mediaConfig } from "@/modules/media/config";
import { cloudinaryResponseSignature } from "@/modules/recruitment/uploads";
import { getMemberProfile } from "./hub";
import { profileExtrasFields } from "./profile-extras";
import { notifyProfileSubmitted } from "./profile-notify";
import { checkHubPhoto } from "./photo-check";

const photoUpload = z.object({
  publicId: z.string().max(300),
  version: z.coerce.number().int().positive(),
  signature: z.string().regex(/^[a-f0-9]{40}$/),
  secureUrl: z.url(),
  width: z.coerce.number().int().min(1).max(20000),
  height: z.coerce.number().int().min(1).max(20000),
  alt: z.string().trim().max(300).default(""),
});

const schema = z.object({
  intent: z.enum(["draft", "submit"]).default("submit"),
  name: z.string().trim().min(1, { error: "Add your name." }).max(80),
  handle: z
    .string()
    .trim()
    .max(40)
    .transform((s) => slugify(s))
    .refine((s) => /^[a-z0-9]+(-[a-z0-9]+)*$/.test(s), { error: "Use lowercase letters, numbers and dashes." }),
  location: z.string().trim().max(80).default(""),
  bio: z.string().trim().max(1200, { error: "Keep the bio under 1,200 characters." }).default(""),
  focus: lines(12, 60),
  ...profileExtrasFields,
  visibility: z.enum(["public", "team", "hidden"], { error: "Pick who can see your profile." }),
  /** "keep", "remove", or a JSON upload result. */
  photo: z.string().max(4000).default("keep"),
  photoAlt: z.string().trim().max(300).default(""),
});

const RESERVED_HANDLES = new Set(["new", "admin", "team", "hub", "join"]);

/**
 * Saves the member's own profile as a draft or sends it for approval. Nothing here touches the
 * live profile: the owner applies it with approveProfile. Only the member's own row is written.
 */
export async function saveMyProfile(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const session = await requireRole("team", "/hub/profile");
  const db = getDb();
  const me = await getMemberProfile(db, session.user.id);
  if (!me) return fail("Your account has no team profile yet. Ask the owner to link one.");
  if (me.status === "former" || me.status === "archived" || me.suspendedAt) return fail("Your profile is closed.");

  const raw = Object.fromEntries([...fd.entries()].filter(([k]) => !k.startsWith("link")).map(([k, v]) => [k, String(v)]));
  const parsed = schema.safeParse(raw);
  if (!parsed.success) return zodFail(parsed.error);
  const v = parsed.data;

  const labels = fd.getAll("linkLabel").map((x) => String(x).trim());
  const hrefs = fd.getAll("linkHref").map((x) => String(x).trim());
  const socials: { label: string; href: string }[] = [];
  for (let i = 0; i < Math.min(labels.length, hrefs.length, 8); i++) {
    if (!labels[i] && !hrefs[i]) continue;
    if (!labels[i] || !/^(https:\/\/|mailto:)\S{3,300}$/.test(hrefs[i])) {
      return fail("Some fields need a look.", { links: "Give each link a label and a full https:// address." });
    }
    socials.push({ label: labels[i].slice(0, 40), href: hrefs[i] });
  }

  if (RESERVED_HANDLES.has(v.handle)) return fail("Some fields need a look.", { handle: "That handle is reserved." });
  const [clash] = await db
    .select({ id: people.id })
    .from(people)
    .where(and(eq(people.handle, v.handle), ne(people.id, me.id)))
    .limit(1);
  if (clash) return fail("Some fields need a look.", { handle: `“${v.handle}” is taken. Try another.` });

  const current = me.pendingProfile?.photo ?? me.photo ?? null;
  let photo: PendingProfile["photo"] = current ? { ...current, alt: v.photoAlt || current.alt } : null;
  if (v.photo === "remove") photo = null;
  else if (v.photo !== "keep") {
    const cfg = mediaConfig();
    const up = photoUpload.safeParse((() => {
      try {
        return JSON.parse(v.photo);
      } catch {
        return null;
      }
    })());
    const asset = up.success ? parseCloudinaryUrl(up.data.secureUrl, cfg.cloud) : null;
    const signed =
      up.success &&
      cfg.apiSecret &&
      up.data.publicId.startsWith(`${cfg.folder}/team/${session.user.id}-`) &&
      cloudinaryResponseSignature(up.data.publicId, up.data.version, cfg.apiSecret) === up.data.signature;
    if (!up.success || !asset || asset.kind !== "image" || !signed || !asset.path.startsWith(`v${up.data.version}/${up.data.publicId}.`)) {
      return fail("Some fields need a look.", { photo: "That photo upload couldn't be verified. Upload it again." });
    }
    if (!cfg.apiKey || !cfg.apiSecret) return fail("Some fields need a look.", { photo: "Photo uploads are not available right now." });
    const size = await checkHubPhoto({ cloud: cfg.cloud, apiKey: cfg.apiKey, apiSecret: cfg.apiSecret, folder: cfg.folder }, up.data.publicId);
    if (!size.ok) return fail("Some fields need a look.", { photo: size.message });
    photo = { path: asset.path, alt: v.photoAlt || up.data.alt || v.name, width: up.data.width, height: up.data.height };
  }

  const draft: PendingProfile = {
    name: v.name,
    handle: v.handle,
    role: me.pendingProfile?.role ?? me.role,
    location: v.location,
    bio: v.bio,
    focus: v.focus,
    skills: v.skills,
    technologies: v.technologies,
    experience: v.experience,
    projects: v.projects,
    socials,
    photo,
    visibility: v.visibility,
  };
  const submit = v.intent === "submit";
  await db
    .update(people)
    .set({ pendingProfile: draft, pendingAt: submit ? new Date() : null, ...(submit ? { reviewNote: null } : {}) })
    .where(eq(people.id, me.id));
  await audit(db, {
    actorId: session.user.id,
    action: submit ? "profile.submit" : "profile.draft",
    entity: "person",
    entityId: me.id,
    diff: { handle: draft.handle, visibility: draft.visibility, photo: Boolean(photo) },
  });
  // The member gets a receipt and every admin address an alert (text: Admin → Email → Templates).
  if (submit) await notifyProfileSubmitted(db, me, draft);
  revalidatePath("/hub");
  revalidatePath("/hub/profile");
  return ok(submit ? "Sent for approval. You'll see it live once the owner approves it." : "Draft saved. Send it for approval when it's ready.");
}

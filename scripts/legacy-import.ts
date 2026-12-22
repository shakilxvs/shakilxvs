import "./load-env";
import fs from "node:fs";
import path from "node:path";
import type { Db } from "@/lib/db";
import { applyPlan, type ImportReport } from "@/modules/legacy-import/apply";
import { buildPlan } from "@/modules/legacy-import/map";
import { cleanDump, type ImageProbe, type LegacyDoc, type LegacyDump } from "@/modules/legacy-import/normalize";

/*
 * Legacy shakilxvs.com (Firestore) -> new Postgres. Phase 11. See docs/LAUNCH-RUNBOOK.md.
 *
 *   npm run legacy:import                               dry run: read Firestore, diff against the target, print counts
 *   npm run legacy:import -- --confirm                  write (one transaction; re-runs are no-ops)
 *
 * Source (read-only, Firestore is never written):
 *   default            firebase-admin with FIREBASE_SERVICE_ACCOUNT (a path to the JSON key, or the JSON itself):
 *                      every collection, private ones included.
 *   --source public    the public Firestore REST API, no credentials: only collections the legacy rules let
 *                      anyone read (content + approved reviews). Private data (clients, invoices, messages) is skipped.
 *   --source json:<dir>  a previous --export (one <collection>.json per collection).
 *   --export <dir>     also save what was read (personal data: keep it under .migration/, which is gitignored).
 *
 * Target:
 *   --target pglite:<dir>   a local PGlite database (default .data/pglite when DATABASE_URL is unset)
 *   DATABASE_URL            otherwise. Writing to it needs --confirm AND LEGACY_IMPORT_CONFIRM=LEGACY-IMPORT.
 *
 * Other flags:
 *   --dry-run          never write (the default without --confirm)
 *   --publish-new      rows new to the rebuild that were public on the legacy site are published (default: draft)
 *   --owner-email <e>  the admin who records imported "paid" payments (default: the first admin)
 *   --rewrite-stored   also rewrite res.cloudinary.com/dot2ulzin URLs already stored in the target (D-021)
 *   --no-probe         don't ask Cloudinary for image sizes (uses 1600x1000)
 *   --verbose          print every diff line (default: first 60)
 *
 * Never printed: the service account, emails, client names, message bodies.
 */

const argv = process.argv.slice(2);
const flag = (name: string) => argv.includes(name);
const opt = (name: string) => {
  const i = argv.indexOf(name);
  return i >= 0 ? argv[i + 1] : undefined;
};

const confirm = flag("--confirm") && !flag("--dry-run");
const cloud = process.env.CLOUDINARY_CLOUD_NAME || process.env.NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME || "shakilxvs";
const source = opt("--source") ?? "admin";
const target = opt("--target") ?? (process.env.DATABASE_URL ? "env" : "pglite:.data/pglite");

/** Collections the legacy rules (firestore.rules) let anyone read. */
const PUBLIC_COLLECTIONS = [
  "portfolio",
  "skills",
  "projects",
  "apps",
  "files",
  "reviews",
  "blog_posts",
  "payment_methods",
  "payment_crypto",
  "payment_gateways",
];
const PRIVATE_COLLECTIONS = [
  "reviews_pending",
  "reviews_rejected",
  "messages",
  "messages_archived",
  "clients",
  "portal_projects",
  "portal_tasks",
  "portal_invoices",
  "portal_messages",
  "portal_files",
  "analytics",
];

// ---------------------------------------------------------------- sources

/** Firestore value -> plain JSON (Timestamps as ISO strings). */
function plain(v: unknown): unknown {
  if (v && typeof v === "object") {
    const o = v as Record<string, unknown> & { toDate?: () => Date };
    if (typeof o.toDate === "function") return o.toDate().toISOString();
    if (Array.isArray(v)) return v.map(plain);
    if ("latitude" in o && "longitude" in o) return { latitude: o.latitude, longitude: o.longitude };
    if (typeof (o as { path?: unknown }).path === "string" && "firestore" in o) return (o as { path: string }).path;
    return Object.fromEntries(Object.entries(o).map(([k, x]) => [k, plain(x)]));
  }
  return v;
}

async function readAdmin(): Promise<LegacyDump> {
  const raw = process.env.FIREBASE_SERVICE_ACCOUNT;
  if (!raw) throw new Error("FIREBASE_SERVICE_ACCOUNT is not set (a path to the service-account JSON, or the JSON). Or use --source public.");
  let credentials: Record<string, string>;
  try {
    credentials = JSON.parse(raw.trim().startsWith("{") ? raw : fs.readFileSync(raw, "utf8"));
  } catch {
    // Never echo the value: it is a private key.
    throw new Error("FIREBASE_SERVICE_ACCOUNT is neither valid JSON nor a readable JSON file.");
  }
  const { initializeApp, cert } = await import("firebase-admin/app");
  const { getFirestore } = await import("firebase-admin/firestore");
  const app = initializeApp({ credential: cert(credentials as never), projectId: credentials.project_id }, "legacy-import");
  const db = getFirestore(app);
  const names = new Set([...PUBLIC_COLLECTIONS, "logPosts", ...PRIVATE_COLLECTIONS]);
  for (const c of await db.listCollections()) names.add(c.id);
  const dump: LegacyDump = {};
  for (const name of names) {
    const snap = await db.collection(name).get();
    if (snap.empty) continue;
    dump[name] = snap.docs.map((d) => ({ id: d.id, data: plain(d.data()) as Record<string, unknown> }));
  }
  return dump;
}

type RestValue = Record<string, unknown>;
function restValue(x: RestValue): unknown {
  if ("stringValue" in x) return x.stringValue;
  if ("integerValue" in x) return Number(x.integerValue);
  if ("doubleValue" in x) return x.doubleValue;
  if ("booleanValue" in x) return x.booleanValue;
  if ("timestampValue" in x) return x.timestampValue;
  if ("nullValue" in x) return null;
  if ("referenceValue" in x) return x.referenceValue;
  if ("geoPointValue" in x) return x.geoPointValue;
  if ("arrayValue" in x) return (((x.arrayValue as { values?: RestValue[] }).values ?? []) as RestValue[]).map(restValue);
  if ("mapValue" in x) return restFields((x.mapValue as { fields?: Record<string, RestValue> }).fields ?? {});
  return null;
}
const restFields = (f: Record<string, RestValue>) => Object.fromEntries(Object.entries(f).map(([k, v]) => [k, restValue(v)]));
type RestDoc = { name: string; fields?: Record<string, RestValue> };
const restDoc = (d: RestDoc): LegacyDoc => ({ id: d.name.split("/").pop()!, data: restFields(d.fields ?? {}) });

async function readPublic(): Promise<LegacyDump> {
  const project = process.env.LEGACY_FIREBASE_PROJECT_ID || "shakilxvs-portfolio";
  const base = `https://firestore.googleapis.com/v1/projects/${project}/databases/(default)/documents`;
  const dump: LegacyDump = {};
  for (const name of PUBLIC_COLLECTIONS) {
    const docs: LegacyDoc[] = [];
    let token = "";
    do {
      const res = await fetch(`${base}/${name}?pageSize=300${token ? `&pageToken=${encodeURIComponent(token)}` : ""}`);
      if (!res.ok) throw new Error(`Firestore REST ${name}: HTTP ${res.status}`);
      const j = (await res.json()) as { documents?: RestDoc[]; nextPageToken?: string };
      docs.push(...(j.documents ?? []).map(restDoc));
      token = j.nextPageToken ?? "";
    } while (token);
    if (docs.length) dump[name] = docs;
  }
  // logPosts: only published ones are public (rules: resource.data.published == true).
  const res = await fetch(`${base}:runQuery`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      structuredQuery: {
        from: [{ collectionId: "logPosts" }],
        where: { fieldFilter: { field: { fieldPath: "published" }, op: "EQUAL", value: { booleanValue: true } } },
      },
    }),
  });
  if (!res.ok) throw new Error(`Firestore REST logPosts: HTTP ${res.status}`);
  const rows = (await res.json()) as { document?: RestDoc }[];
  dump.logPosts = rows.filter((r) => r.document).map((r) => restDoc(r.document!));
  return dump;
}

function readJson(dir: string): LegacyDump {
  const dump: LegacyDump = {};
  for (const file of fs.readdirSync(dir).filter((f) => f.endsWith(".json"))) {
    const parsed = JSON.parse(fs.readFileSync(path.join(dir, file), "utf8")) as LegacyDoc[] | Record<string, Record<string, unknown>>;
    dump[file.replace(/\.json$/, "")] = Array.isArray(parsed) ? parsed : Object.entries(parsed).map(([id, data]) => ({ id, data }));
  }
  return dump;
}

/** Image size from Cloudinary (public fl_getinfo endpoint). Cached per path. */
function cloudinaryProbe(): ImageProbe {
  const cache = new Map<string, { width: number; height: number } | null>();
  return async (p) => {
    if (cache.has(p)) return cache.get(p)!;
    let size: { width: number; height: number } | null = null;
    try {
      const res = await fetch(`https://res.cloudinary.com/${cloud}/image/upload/fl_getinfo/${p}`, { signal: AbortSignal.timeout(10_000) });
      if (res.ok) {
        const j = (await res.json()) as { input?: { width?: number; height?: number } };
        if (j.input?.width && j.input?.height) size = { width: j.input.width, height: j.input.height };
      }
    } catch {
      size = null;
    }
    cache.set(p, size);
    return size;
  };
}

// ---------------------------------------------------------------- target

async function openTarget(): Promise<{ db: Db; close: () => Promise<void>; label: string }> {
  if (target === "env") {
    if (!process.env.DATABASE_URL) throw new Error("--target env needs DATABASE_URL.");
    if (confirm && process.env.LEGACY_IMPORT_CONFIRM !== "LEGACY-IMPORT") {
      throw new Error("Writing to DATABASE_URL needs LEGACY_IMPORT_CONFIRM=LEGACY-IMPORT as well as --confirm. See docs/LAUNCH-RUNBOOK.md.");
    }
    const { createNeonDb } = await import("@/lib/db/client");
    return { db: createNeonDb(process.env.DATABASE_URL), close: async () => {}, label: "DATABASE_URL (remote)" };
  }
  if (target.startsWith("pglite:")) {
    const dir = target.slice("pglite:".length) || ".data/pglite";
    if (!fs.existsSync(dir)) throw new Error(`No PGlite database at ${dir}. Run npm run db:local && npm run db:seed first.`);
    const { createPgliteDb } = await import("@/lib/db/client");
    const { migratePglite } = await import("@/lib/db/migrate");
    const local = createPgliteDb(dir);
    await migratePglite(local.client);
    return { db: local.db, close: () => local.client.close(), label: `PGlite ${dir}` };
  }
  throw new Error(`Unknown --target ${target}. Use pglite:<dir> or env.`);
}

// ---------------------------------------------------------------- run

function printReport(r: ImportReport, read: Record<string, number>, mode: string, label: string) {
  console.info(`\nLegacy import · ${mode} · target ${label} · cloud ${cloud}\n`);
  console.info("Read from Firestore:");
  for (const [c, n] of Object.entries(read).sort()) console.info(`  ${c.padEnd(20)} ${n}`);
  console.info("\nTarget tables:            insert  update  same  skipped");
  for (const [tbl, c] of Object.entries(r.tables).sort()) {
    console.info(`  ${tbl.padEnd(24)} ${String(c.insert).padStart(6)}  ${String(c.update).padStart(6)}  ${String(c.unchanged).padStart(4)}  ${String(c.skipped).padStart(7)}`);
  }
  const reasons = new Map<string, number>();
  for (const s of r.skipped) reasons.set(`${s.collection}: ${s.reason}`, (reasons.get(`${s.collection}: ${s.reason}`) ?? 0) + 1);
  if (reasons.size) {
    console.info("\nSkipped:");
    for (const [k, n] of reasons) console.info(`  ${n} × ${k}`);
  }
  const lines = flag("--verbose") ? r.diff : r.diff.slice(0, 60);
  if (lines.length) {
    console.info("\nDiff:");
    for (const l of lines) console.info(`  ${l}`);
    if (r.diff.length > lines.length) console.info(`  … ${r.diff.length - lines.length} more (--verbose)`);
  }
  for (const w of r.warnings) console.warn(`\nWARNING: ${w}`);
}

const started = Date.now();
const raw =
  source === "admin" ? await readAdmin() : source === "public" ? await readPublic() : source.startsWith("json:") ? readJson(source.slice(5)) : null;
if (!raw) throw new Error(`Unknown --source ${source}. Use admin, public or json:<dir>.`);

const exportDir = opt("--export");
if (exportDir) {
  fs.mkdirSync(exportDir, { recursive: true, mode: 0o700 });
  for (const [name, docs] of Object.entries(raw)) fs.writeFileSync(path.join(exportDir, `${name}.json`), JSON.stringify(docs, null, 1), { mode: 0o600 });
  console.info(`Exported ${Object.keys(raw).length} collections to ${exportDir} (personal data: never commit).`);
}

const dump = cleanDump(raw, cloud);
const plan = await buildPlan(dump, { cloud, probe: flag("--no-probe") ? undefined : cloudinaryProbe(), publishNew: flag("--publish-new") });
const { db, close, label } = await openTarget();
try {
  const report = await applyPlan(db, plan, {
    write: confirm,
    cloud,
    ownerEmail: opt("--owner-email"),
    rewriteStored: flag("--rewrite-stored"),
  });
  printReport(report, plan.read, confirm ? "WRITE" : "DRY RUN (nothing written; add --confirm to write)", label);
  if (source === "public") console.info("\nNote: --source public reads public collections only. Private data needs FIREBASE_SERVICE_ACCOUNT.");
  console.info(`\nDone in ${((Date.now() - started) / 1000).toFixed(1)}s.`);
} finally {
  await close();
}
process.exit(0);

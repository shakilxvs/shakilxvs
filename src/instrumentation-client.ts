import { initBotId } from "botid/client/core";

// Zod probes `new Function("")` the first time it parses an object, to pick its JIT path. The
// nonce CSP on admin, hub, portal and sign-in has no 'unsafe-eval', so the probe logged a CSP
// violation in the console. Jitless parsing skips the probe; client forms are small.
// Set through the global object zod 4 reads its config from (zod/v4/core: globalThis.__zod_globalConfig,
// which z.config() writes to) rather than by importing zod: this file runs on every page, and the
// import put all of zod (~33 KB gzipped) into the shared bundle of every public page.
const zodGlobal = globalThis as typeof globalThis & { __zod_globalConfig?: { jitless?: boolean } };
(zodGlobal.__zod_globalConfig ??= {}).jitless = true;

// Vercel BotID (D-023): attaches challenge headers to same-site POSTs, which is how React
// server actions reach the server. Forms are checked with checkBotId() in modules/forms/turnstile.ts.
// Production on Vercel only: elsewhere (local, CI, previews) the server skips the check, and the
// client challenge has no Vercel endpoint to talk to.
if (process.env.NEXT_PUBLIC_VERCEL_ENV === "production") {
  initBotId({
    protect: [{ path: "/*", method: "POST" }],
  });
}

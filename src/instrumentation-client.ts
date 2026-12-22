import { initBotId } from "botid/client/core";
import { z } from "zod";

// Zod probes `new Function("")` the first time it parses an object, to pick its JIT path. The
// nonce CSP on admin, hub, portal and sign-in has no 'unsafe-eval', so the probe logged a CSP
// violation in the console. Jitless parsing skips the probe; client forms are small.
z.config({ jitless: true });

// Vercel BotID (D-023): attaches challenge headers to same-site POSTs, which is how React
// server actions reach the server. Forms are checked with checkBotId() in modules/forms/turnstile.ts.
// Production on Vercel only: elsewhere (local, CI, previews) the server skips the check, and the
// client challenge has no Vercel endpoint to talk to.
if (process.env.NEXT_PUBLIC_VERCEL_ENV === "production") {
  initBotId({
    protect: [{ path: "/*", method: "POST" }],
  });
}

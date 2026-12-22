import { initBotId } from "botid/client/core";

// Vercel BotID (D-023): attaches challenge headers to same-site POSTs, which is how React
// server actions reach the server. Forms are checked with checkBotId() in modules/forms/turnstile.ts.
initBotId({
  protect: [{ path: "/*", method: "POST" }],
});

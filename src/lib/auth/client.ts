import { magicLinkClient, twoFactorClient } from "better-auth/client/plugins";
import { createAuthClient } from "better-auth/react";

/** Browser auth client. Imported only by sign-in / account screens, never by public pages. */
export const authClient = createAuthClient({
  plugins: [twoFactorClient(), magicLinkClient()],
});

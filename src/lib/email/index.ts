import { env } from "@/env";

export type EmailMessage = { to: string; subject: string; text: string; html?: string };

/** Messages captured by the dev/test stub, newest last. */
export const devOutbox: EmailMessage[] = [];

/**
 * Sends a transactional email through Resend's HTTP API (no SDK, nothing extra bundled).
 * Without RESEND_API_KEY outside production, the message is stubbed: kept in `devOutbox`
 * and logged to the server console so magic links can be used locally.
 */
export async function sendEmail(message: EmailMessage): Promise<void> {
  const e = env();
  if (!e.RESEND_API_KEY) {
    if (e.VERCEL_ENV === "production") throw new Error("Email is not configured (RESEND_API_KEY)");
    devOutbox.push(message);
    if (e.NODE_ENV !== "test") {
      console.info(`[email:stub] to=${message.to} subject="${message.subject}"\n${message.text}`);
    }
    return;
  }

  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${e.RESEND_API_KEY}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      from: e.EMAIL_FROM,
      to: [message.to],
      subject: message.subject,
      text: message.text,
      html: message.html,
    }),
  });
  if (!res.ok) {
    throw new Error(`Resend rejected the email (status ${res.status})`);
  }
}

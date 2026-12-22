/**
 * Email lives in the email module (src/modules/email): templates, Resend, the daily guard,
 * the log and the webhook. This re-export keeps `@/lib/email` imports working.
 */
export { sendEmail, type SendEmailInput } from "@/modules/email";

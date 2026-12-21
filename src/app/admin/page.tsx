import { Placeholder } from "@/components/app/app-shell";
import { requireRole } from "@/lib/auth/guard";

export default async function Page() {
  // Pages check again: layouts don't re-run on every client navigation.
  await requireRole("admin", "/admin");
  return <Placeholder title="Owner console" lead="Overview, inbox, content, people, payments and security arrive in Phase 5." />;
}

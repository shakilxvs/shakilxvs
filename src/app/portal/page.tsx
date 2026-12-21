import { Placeholder } from "@/components/app/app-shell";
import { requireRole } from "@/lib/auth/guard";

export default async function Page() {
  // Pages check again: layouts don't re-run on every client navigation.
  await requireRole("client", "/portal");
  return <Placeholder title="Client portal" lead="Projects, invoices and files arrive in Phase 7." />;
}

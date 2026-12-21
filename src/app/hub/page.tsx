import { Placeholder } from "@/components/app/app-shell";
import { requireRole } from "@/lib/auth/guard";

export default async function Page() {
  // Pages check again: layouts don't re-run on every client navigation.
  await requireRole("team", "/hub");
  return <Placeholder title="Team hub" lead="Your dashboard, profile and tasks arrive in Phase 6." />;
}

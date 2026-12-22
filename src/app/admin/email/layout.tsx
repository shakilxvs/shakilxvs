import type { Metadata } from "next";
import { PageHead } from "@/components/admin/ui";
import { requireAdmin } from "@/modules/admin/context";
import { usage } from "@/modules/email/activity";
import { replyToAddress } from "@/modules/email";
import { EmailTabs } from "./tabs";
import "./email.css";

export const metadata: Metadata = { title: { default: "Email center", template: "%s · Email center" } };

export default async function Layout({ children }: LayoutProps<"/admin/email">) {
  const { db } = await requireAdmin("/admin/email");
  const u = await usage(db);
  const pct = Math.min(100, Math.round((u.today / u.dailyLimit) * 100));
  return (
    <>
      <PageHead title="Email center" lead={`Sent through Resend from ${replyToAddress()}`}>
        <div className="e-quota" title={`${u.month.toLocaleString("en")} of ${u.monthlyLimit.toLocaleString("en")} this month`}>
          <span>
            <strong>{u.today}</strong> <span className="a-hint">of {u.dailyLimit} today</span>
          </span>
          <span
            className="e-meter"
            role="meter"
            aria-label="Daily email limit used"
            aria-valuemin={0}
            aria-valuemax={u.dailyLimit}
            aria-valuenow={u.today}
            data-tone={pct >= 90 ? "warn" : undefined}
          >
            <span style={{ width: `${pct}%` }} />
          </span>
        </div>
      </PageHead>
      <EmailTabs />
      {children}
    </>
  );
}

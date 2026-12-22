import type { Metadata } from "next";
import Link from "next/link";
import { PageHead } from "@/components/admin/ui";
import { requireAdmin } from "@/modules/admin/context";
import { hasPlaceholders, isShown } from "@/modules/payments/methods";
import { getPaymentMethods } from "@/modules/payments/queries";
import { MethodsForm } from "./methods-form";
import "../payments.css";

export const metadata: Metadata = { title: "Payment methods" };

export default async function Page() {
  const { db } = await requireAdmin("/admin/payments/methods");
  const methods = await getPaymentMethods(db);
  const sample = methods.some((m) => isShown(m) && hasPlaceholders(m));
  return (
    <>
      <PageHead title="Payment methods" lead="How clients can pay. Each pay page shows the enabled methods that take its invoice's currency.">
        <Link className="btn bs a-btn" href="/admin/payments">
          Back to payments
        </Link>
      </PageHead>
      {sample ? (
        <p className="a-banner" data-tone="error" style={{ margin: "0 0 16px" }}>
          Some details are still [placeholders]. Pay pages label them as sample details until you fill them in.
        </p>
      ) : null}
      <MethodsForm initial={methods} />
    </>
  );
}

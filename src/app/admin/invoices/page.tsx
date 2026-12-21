import { redirect } from "next/navigation";

/** Invoices are listed with their payments. */
export default function Page() {
  redirect("/admin/payments");
}

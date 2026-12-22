import { redirect } from "next/navigation";

/** Folded into the site editor. */
export default function Page() {
  redirect("/admin/editor?panel=theme");
}

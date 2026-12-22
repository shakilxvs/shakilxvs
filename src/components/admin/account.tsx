"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { authClient } from "@/lib/auth/client";
import { AdminIcon } from "./icon";

function initials(email: string) {
  const name = email
    .split("@")[0]
    .replace(/[^a-z]/gi, " ")
    .trim();
  const parts = name.split(/\s+/);
  return ((parts[0]?.[0] ?? "") + (parts[1]?.[0] ?? parts[0]?.[1] ?? "")).toUpperCase() || "A";
}

/** Pinned at the foot of the sidebar: who is signed in, a link to two-factor, and sign out. */
export function AccountBlock({ email }: { email: string }) {
  const router = useRouter();
  const [leaving, setLeaving] = useState(false);
  return (
    <div className="a-acct" data-account>
      <Link className="a-acct-id" href="/account/two-factor?next=%2Fadmin" title="Two-factor and backup codes">
        <span className="a-av" aria-hidden="true">
          {initials(email)}
        </span>
        <span className="a-acct-t">
          <strong>{email}</strong>
          <span>
            Admin, <span className="a-acct-2fa">2FA on</span>
          </span>
        </span>
      </Link>
      <button
        type="button"
        className="a-ib a-tip"
        aria-label="Sign out"
        data-tip="Sign out"
        disabled={leaving}
        onClick={async () => {
          setLeaving(true);
          await authClient.signOut();
          router.push("/sign-in");
          router.refresh();
        }}
      >
        <AdminIcon size={19} d="M9 4H6a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h3M14 8l4 4-4 4M18 12H9" />
      </button>
    </div>
  );
}

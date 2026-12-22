"use client";

import { usePathname } from "next/navigation";
import { useEffect, useRef } from "react";
import { AdminIcon } from "./icon";

/**
 * Phones and narrow windows: a menu button that opens the sidebar as a modal drawer (native <dialog>,
 * so focus stays inside and Escape closes it). Closes on navigation and on a tap outside.
 */
export function MobileNav({ children }: { children: React.ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  const pathname = usePathname();
  useEffect(() => {
    ref.current?.close();
  }, [pathname]);
  // Widening the window past the breakpoint shows the real sidebar: drop the drawer.
  useEffect(() => {
    const mq = window.matchMedia("(min-width: 900px)");
    const onChange = () => mq.matches && ref.current?.close();
    mq.addEventListener("change", onChange);
    return () => mq.removeEventListener("change", onChange);
  }, []);
  return (
    <>
      <button type="button" className="a-ib a-menu" aria-label="Open menu" aria-haspopup="dialog" onClick={() => ref.current?.showModal()}>
        <AdminIcon d="M4 7h16M4 12h16M4 17h10" />
      </button>
      <dialog
        ref={ref}
        className="a-drawer"
        aria-label="Menu"
        onClick={(e) => {
          // A tap on the backdrop, or on any link (even the current page's), closes the drawer.
          if (e.target === ref.current || (e.target as Element).closest("a")) ref.current?.close();
        }}
      >
        <div className="a-side a-side-drawer">
          <button type="button" className="a-ib a-drawer-x" aria-label="Close menu" onClick={() => ref.current?.close()}>
            <AdminIcon d="M6 6l12 12M18 6L6 18" />
          </button>
          {children}
        </div>
      </dialog>
    </>
  );
}

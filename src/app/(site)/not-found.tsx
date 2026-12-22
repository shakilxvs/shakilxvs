import type { Metadata } from "next";
import { NotFoundContent } from "@/components/site/not-found-content";

export const metadata: Metadata = {
  title: "Page not found",
  robots: { index: false },
};

/** 404 inside the public layout (which already renders the header and footer). */
export default function NotFound() {
  return (
    <div className="bgp">
      <NotFoundContent />
    </div>
  );
}

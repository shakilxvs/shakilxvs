import type { Metadata } from "next";
import { PageHead } from "@/components/admin/ui";
import { requireAdmin } from "@/modules/admin/context";
import { listMedia } from "@/modules/media/actions";
import { mediaConfig } from "@/modules/media/config";
import { MediaLibrary } from "./media-library";
import "./media.css";

export const metadata: Metadata = { title: "Media" };

export default async function Page() {
  await requireAdmin("/admin/media");
  const cfg = mediaConfig();
  const { items } = await listMedia("", 120);
  return (
    <>
      <PageHead
        title="Media"
        lead="Images and files on Cloudinary that the editors can pick from. Good alt text describes what the image shows."
      />
      <MediaLibrary initial={items} uploads={cfg.uploads} cloud={cfg.cloud} />
    </>
  );
}

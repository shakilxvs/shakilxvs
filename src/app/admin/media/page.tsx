import type { Metadata } from "next";
import { PageHead } from "@/components/admin/ui";
import { requireAdmin } from "@/modules/admin/context";
import { listMedia } from "@/modules/media/actions";
import { mediaConfig } from "@/modules/media/config";
import { MediaLibrary } from "./media-library";

export const metadata: Metadata = { title: "Media" };

export default async function Page() {
  await requireAdmin("/admin/media");
  const cfg = mediaConfig();
  const { items } = await listMedia("", 120);
  return (
    <>
      <PageHead
        title="Media"
        lead="Images and files on Cloudinary that the editors pick from. Good alt text says what the image shows."
      />
      <MediaLibrary initial={items} uploads={cfg.uploads} cloud={cfg.cloud} />
    </>
  );
}

import Image, { type ImageProps } from "next/image";
import { cld } from "@/lib/cloudinary-loader";

type Props = Omit<ImageProps, "src" | "width" | "height" | "alt"> & {
  /** Stored Cloudinary path, `v123/folder/id.ext`. */
  path: string;
  alt: string;
  width: number;
  height: number;
  /** Optional crop step applied before sizing, e.g. `c_fill,g_north,ar_5:4`. */
  crop?: string;
};

/** next/image over a Cloudinary asset; the custom loader adds f_auto, q_auto:eco and the width. */
export function CldImage({ path, crop, alt, width, height, ...rest }: Props) {
  return <Image src={cld(path, crop)} alt={alt} width={width} height={height} {...rest} />;
}

import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "shakilxvs",
    short_name: "shakilxvs",
    description: "A product and technology studio.",
    start_url: "/",
    display: "standalone",
    background_color: "#FAF8FF",
    theme_color: "#14112B",
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png" },
    ],
  };
}

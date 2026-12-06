import type { MetadataRoute } from "next";
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "STAIGER BG",
    short_name: "STAIGER",
    description: "Продажба, наем, сервиз и транспорт на техника.",
    start_url: "/bg",
    display: "browser",
    background_color: "#FFFFFF",
    theme_color: "#082D58",
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png" },
      { src: "/images/brand/favicon-48.png", sizes: "48x48", type: "image/png" },
    ],
  };
}

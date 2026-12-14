import type { MetadataRoute } from "next";

/** Makes the site installable ("Add to Home Screen" / Install app). */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "KL Transit Map",
    short_name: "KL Transit",
    description: "Rapid KL LRT, MRT & Monorail map, trip planner and rider reports. Bahasa Melayu & English.",
    start_url: "/",
    scope: "/",
    display: "standalone",
    orientation: "portrait",
    background_color: "#f4f1ea",
    theme_color: "#121417",
    lang: "en",
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png" },
      { src: "/icons/maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}

import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "MYNIVO",
    short_name: "MYNIVO",
    description: "Dein Leben. Euer Alltag. Alles im Blick.",
    start_url: "/uebersicht",
    scope: "/",
    display: "standalone",
    orientation: "portrait",
    background_color: "#F5F6F8",
    theme_color: "#6366F1",
    lang: "de",
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png" },
      { src: "/icons/maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
      { src: "/icons/icon.svg", sizes: "any", type: "image/svg+xml" },
    ],
    shortcuts: [
      { name: "Ausgabe erfassen", url: "/finanzen?neu=ausgabe" },
      { name: "Einkaufsliste", url: "/einkaufen" },
    ],
  };
}

import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Présence",
    short_name: "Présence",
    description: "Présences universitaires par QR Code",
    lang: "fr",
    start_url: "/",
    display: "standalone",
    background_color: "#f3f4f4",
    theme_color: "#f3f4f4",
    icons: [
      { src: "/icone-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icone-512.png", sizes: "512x512", type: "image/png" },
      { src: "/icone-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}

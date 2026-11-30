import type { MetadataRoute } from "next";
import { siteConfig } from "@/config/site";

// Lets people "Install app" / "Add to Home screen" so it opens like a normal phone app.
// Icon file names change whenever the icon changes, because browsers cache them hard.
export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/admin",
    name: siteConfig.name,
    short_name: siteConfig.name,
    description: siteConfig.description,
    start_url: "/admin",
    scope: "/",
    display: "standalone",
    background_color: "#fdfaf6",
    theme_color: "#fdfaf6",
    icons: [
      { src: "/brand/app-logo-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/brand/app-logo-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/brand/app-logo-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}

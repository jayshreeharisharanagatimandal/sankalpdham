import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Build date shown in Settings next to the version ("updated <date>").
  env: {
    NEXT_PUBLIC_BUILD_DATE: new Date().toISOString().slice(0, 10),
  },
  /* config options here */
  output: "standalone",
  // The installed app checks this file to find updates, so it must never be cached.
  async headers() {
    return [
      {
        source: "/sw.js",
        headers: [
          { key: "Cache-Control", value: "no-cache, no-store, must-revalidate" },
          { key: "Service-Worker-Allowed", value: "/" },
        ],
      },
    ];
  },
  experimental: {
    // Pages already visited open instantly for 5 minutes; their data still refreshes in the background.
    staleTimes: { dynamic: 300 },
    agentFeedback: true,
  },
  cacheComponents: true,
  partialPrefetching: true,
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;

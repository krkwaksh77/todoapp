import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* config options here */
  // Allow opening the dev server from this PC's LAN address (not only localhost).
  allowedDevOrigins: ["172.30.1.57"],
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

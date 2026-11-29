import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* config options here */
  cacheComponents: true,
  partialPrefetching: true,
  // Private ERP portal: legacy public storefront URLs go straight to staff sign-in.
  async redirects() {
    return [
      "/collections",
      "/about",
      "/contact",
      "/how-it-works",
      "/garment/:path*",
    ].map((source) => ({ source, destination: "/erp/login", permanent: false }));
  },
  async headers() {
    return [
      {
        source: "/(erp|api)/:path*",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "X-Frame-Options", value: "DENY" },
          { key: "Referrer-Policy", value: "same-origin" },
        ],
      },
    ];
  },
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

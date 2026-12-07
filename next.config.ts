import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* config options here */
  cacheComponents: true,
  partialPrefetching: true,
  // Private CRM portal: legacy public storefront URLs go straight to staff sign-in.
  async redirects() {
    return [
      "/collections",
      "/about",
      "/contact",
      "/how-it-works",
      "/garment/:path*",
    ]
      .map((source) => ({ source, destination: "/crm/login", permanent: false }))
      // Old /erp/* links and bookmarks keep working (temporary 307 until verified live; query strings are preserved).
      .concat([
        { source: "/erp", destination: "/crm/dashboard", permanent: false },
        { source: "/erp/:path*", destination: "/crm/:path*", permanent: false },
      ]);
  },
  async headers() {
    return [
      {
        source: "/(crm|erp|api)/:path*",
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

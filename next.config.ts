import type { NextConfig } from "next";

// Standard hardening headers for every route. A full CSP needs the inline styles and scripts mapped
// first, so it is left for later.
const securityHeaders = [
  { key: "X-Frame-Options", value: "DENY" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
];

const nextConfig: NextConfig = {
  async headers() {
    return [{ source: "/:path*", headers: securityHeaders }];
  },
  // PGlite ships WASM + data files that must be loaded from node_modules at runtime.
  serverExternalPackages: ["@electric-sql/pglite", "wawoff2"],
  // Shared tools (exporter + its guide) are read from disk at runtime by these routes.
  outputFileTracingIncludes: {
    "/api/mcp": ["./shared/**/*"],
    "/api/bundle/*": ["./shared/**/*"],
    // The Effects page lists its preview pictures at runtime.
    "/effects": ["./public/effects/*"],
    // The plan picker lists effect previews at runtime too.
    "/pricing/[planId]": ["./public/effects/*"],
  },
  // Engine ZIP uploads from the admin panel go through a Server Action.
  // staleTimes.dynamic: revisiting a page within 30 s reuses it instead of waiting on the server.
  experimental: { serverActions: { bodySizeLimit: "20mb" }, staleTimes: { dynamic: 30 } },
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

import type { NextConfig } from "next";
import { dirname } from "node:path";
import { fileURLToPath } from "node:url";

const nextConfig: NextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  // Pin the workspace root so parent-directory lockfiles don't confuse tracing.
  outputFileTracingRoot: dirname(fileURLToPath(import.meta.url)),
  // Standalone output makes the Docker image small: only the files the server
  // actually imports are copied in, not the whole node_modules tree.
  //
  // Gated behind an env var because producing it requires creating symlinks, and
  // Windows refuses that without Developer Mode or elevation. Local builds stay on
  // the default output; the Dockerfile sets this to "1".
  output: process.env.NEXT_OUTPUT_STANDALONE === "1" ? "standalone" : undefined,
  experimental: {
    // Catalog JSON is read from disk at build time; keep it out of the bundle graph.
    serverSourceMaps: false,
  },
  images: {
    remotePatterns: [{ protocol: "https", hostname: "**" }],
  },
  async headers() {
    return [
      {
        source: "/api/:path*",
        headers: [
          { key: "Access-Control-Allow-Origin", value: "*" },
          { key: "Access-Control-Allow-Methods", value: "GET,OPTIONS" },
          { key: "Cache-Control", value: "public, max-age=300, s-maxage=3600" },
        ],
      },
    ];
  },
};

export default nextConfig;

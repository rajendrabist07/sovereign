import type { NextConfig } from "next";
import path from "node:path";

const nextConfig: NextConfig = {
  reactStrictMode: true,
  async redirects() {
    return [{ source: "/favicon.ico", destination: "/icon", permanent: false }];
  },
  transpilePackages: ["@sovereign/db", "@sovereign/shared"],
  turbopack: {
    root: path.join(__dirname, "../..")
  }
};

export default nextConfig;
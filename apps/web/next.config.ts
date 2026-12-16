import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  reactStrictMode: true,
  transpilePackages: ["@luminasset/estimator-core"],
};

export default nextConfig;

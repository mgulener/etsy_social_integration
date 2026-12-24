import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  reactStrictMode: true,
  allowedDevOrigins: ["192.168.1.107"],
  experimental: {
    useTypeScriptCli: false
  }
};

export default nextConfig;

import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Build mandiri (.next/standalone) untuk image Docker di VPS. Vercel tetap jalan normal.
  output: "standalone",
};

export default nextConfig;

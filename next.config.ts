import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Share only the numeric checkout rate with the currency display.
  env: { NEXT_PUBLIC_INR_PER_USD: String(Number(process.env.INR_PER_USD ?? 90)) },
};

export default nextConfig;

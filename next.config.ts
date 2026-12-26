import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  async headers() {
    return [
      {
        source: "/connect/:path*",
        headers: [
          { key: "Content-Security-Policy", value: "frame-ancestors 'none'" },
          { key: "X-Frame-Options", value: "DENY" },
          { key: "Referrer-Policy", value: "same-origin" },
        ],
      },
    ];
  },
  // Share only the numeric checkout rate with the currency display.
  env: {
    NEXT_PUBLIC_INR_PER_USD: String(Number(process.env.INR_PER_USD ?? 90)),
  },
};

export default nextConfig;

import type { NextConfig } from "next";

import { getSiteUrl } from "./src/lib/site-url";

const publicSiteUrl = new URL(getSiteUrl());

const nextConfig: NextConfig = {
  distDir: process.env.NODE_ENV === "development" ? ".next-local" : ".next",
  output: "standalone",
  poweredByHeader: false,
  reactStrictMode: true,
  trailingSlash: true,
  // Native HMAC requests cannot follow redirects or change their signed path.
  // Canonical page redirects are handled explicitly in proxy.ts to avoid self-redirects.
  skipTrailingSlashRedirect: true,
  skipProxyUrlNormalize: true,
  images: {
    // Only public artwork can enter the image cache. Never forward a query,
    // a signed request or a customer endpoint through the optimizer.
    localPatterns: [
      { pathname: "/backend-gateway/media/*", search: "" },
      { pathname: "/images/**", search: "" },
      { pathname: "/pwa/**", search: "" },
    ],
    deviceSizes: [384, 480, 640, 768, 960, 1280, 1536, 1920],
    imageSizes: [32, 64, 96, 128, 192, 256, 320],
    formats: ["image/webp"],
    minimumCacheTTL: 3600,
    maximumDiskCacheSize: 256 * 1024 * 1024,
  },
  async headers() {
    return [
      {
        source: "/sw.js",
        headers: [
          { key: "Cache-Control", value: "no-store, max-age=0" },
          { key: "Service-Worker-Allowed", value: "/" },
          {
            key: "Content-Type",
            value: "application/javascript; charset=utf-8",
          },
        ],
      },
      {
        source: "/(.*)",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "X-Frame-Options", value: "SAMEORIGIN" },
          { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
          { key: "X-DNS-Prefetch-Control", value: "off" },
          {
            key: "Permissions-Policy",
            value: "camera=(), microphone=(), geolocation=(self)",
          },
          ...(publicSiteUrl.protocol === "https:"
            ? [
                {
                  key: "Strict-Transport-Security",
                  value: "max-age=31536000; includeSubDomains",
                },
              ]
            : []),
        ],
      },
    ];
  },
};

export default nextConfig;

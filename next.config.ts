import type { NextConfig } from "next";
import { PHASE_DEVELOPMENT_SERVER } from "next/constants";

function securityHeaders(isDev: boolean) {
  return [
    { key: "X-Content-Type-Options", value: "nosniff" },
    { key: "X-Frame-Options", value: "DENY" },
    { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
    { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
    { key: "X-Permitted-Cross-Domain-Policies", value: "none" },
    { key: "X-DNS-Prefetch-Control", value: "off" },
    { key: "Origin-Agent-Cluster", value: "?1" },
    {
      key: "Permissions-Policy",
      value: "camera=(), microphone=(), geolocation=(), payment=(), usb=(), bluetooth=(), serial=(), hid=()",
    },
    {
      key: "Strict-Transport-Security",
      value: "max-age=63072000; includeSubDomains",
    },
    {
      key: "Content-Security-Policy",
      value: [
        "default-src 'self'",
        "base-uri 'self'",
        "form-action 'self'",
        "frame-ancestors 'none'",
        "object-src 'none'",
        `script-src 'self' 'unsafe-inline'${isDev ? " 'unsafe-eval'" : ""}`,
        "style-src 'self' 'unsafe-inline'",
        "img-src 'self' data: https:",
        "font-src 'self' data:",
        "connect-src 'self'",
        "frame-src https://www.youtube.com https://www.youtube-nocookie.com",
        ...(!isDev ? ["upgrade-insecure-requests"] : []),
      ].join("; "),
    },
  ];
}

const nextConfig = (phase: string): NextConfig => {
  const isDev = phase === PHASE_DEVELOPMENT_SERVER;
  return {
    distDir: isDev ? ".next-dev" : ".next",
    reactStrictMode: true,
    poweredByHeader: false,
    serverExternalPackages: ["undici"],
    images: { unoptimized: true },
    eslint: { ignoreDuringBuilds: true },
    experimental: {
      // The PBA feeds are large JSON documents; keep them out of client bundles.
      serverSourceMaps: false,
      staleTimes: {
        dynamic: 0,
        static: 30,
      },
      optimizePackageImports: [
        "lucide-react",
        "@radix-ui/react-dialog",
        "@radix-ui/react-popover",
        "@radix-ui/react-tabs",
        "cmdk",
      ],
    },
    async rewrites() {
      // Filtered URLs need request-specific rendering. Only the default views share HTML.
      const without = (...keys: string[]) => keys.map(key => ({ type: "query" as const, key }));
      return {
        beforeFiles: [
          {
            source: "/players",
            missing: without("league", "q", "initial", "nation", "sort", "page"),
            destination: "/players/overview",
          },
          {
            source: "/rankings",
            missing: without("league", "season", "tour", "metric"),
            destination: "/rankings/overview",
          },
        ],
        afterFiles: [],
        fallback: [],
      };
    },
    async headers() {
      return [
        {
          source: "/(.*)",
          headers: securityHeaders(isDev),
        },
      ];
    },
  };
};

export default nextConfig;

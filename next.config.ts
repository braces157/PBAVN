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
      // Only known filter combinations can reuse the same rendered HTML.
      const without = (...keys: string[]) => keys.map(key => ({ type: "query" as const, key }));
      return {
        beforeFiles: [
          {
            source: "/players/:memCode(M[0-9]{1,12})",
            missing: without("season"),
            destination: "/players/:memCode/overview",
          },
          {
            source: "/players/:memCode(M[0-9]{1,12})/matches",
            missing: without("season", "result"),
            destination: "/players/:memCode/matches/overview",
          },
          {
            source: "/matches/:pstCode([0-9]{1,12})",
            missing: without("tour", "seq", "round", "watch", "live"),
            destination: "/matches/:pstCode/overview",
          },
          {
            source: "/umb/matches/:matchNo([0-9]{1,12})",
            missing: without("game"),
            destination: "/umb/matches/:matchNo/overview",
          },
          ...[
            ["teams", "season", "round"],
            ["teams/players", "season", "round", "sort", "team"],
            ["teams/matches", "season", "round", "club"],
            ["compare", "a", "b", "q1", "q2", "season"],
            ["records", "season", "circuit", "stat"],
            ["tournaments", "season", "league"],
            ["news", "tab", "page"],
          ].map(([view, ...filters]) => ({
            source: `/${view}`,
            missing: without(...filters),
            destination: `/${view}/overview`,
          })),
          {
            source: "/schedule/:seq(tour[A-Za-z0-9_-]+)",
            missing: without("tab", "all"),
            destination: "/schedule/:seq/overview",
          },
          {
            source: "/teams/:code(T[0-9]+)",
            missing: without("season", "round"),
            destination: "/teams/:code/overview",
          },
          {
            source: "/teams/matches/:gameNo([0-9]{1,4})",
            has: [
              { type: "query", key: "season", value: "(?<year>[0-9]{4})" },
              { type: "query", key: "round", value: "(?<roundCode>[0-9]{1,5})" },
            ],
            missing: without("set"),
            destination: "/teams/matches/:gameNo/overview/:year/:roundCode",
          },
          {
            source: "/schedule",
            missing: without("day", "season", "league"),
            destination: "/schedule/overview",
          },
          ...["players", "rankings"].flatMap(view =>
            ["PBA1", "LPBA1", "PBA2"].map(league => ({
              source: `/${view}`,
              has: [{ type: "query" as const, key: "league", value: league }],
              missing: view === "players"
                ? without("q", "initial", "nation", "sort", "page")
                : without("season", "tour", "metric"),
              destination: `/${view}/overview/${league}`,
            })),
          ),
          ...["PBA1", "LPBA1", "PBA2"].flatMap(league => ["prize", "point"].map(metric => ({
            source: "/rankings",
            has: [
              { type: "query" as const, key: "league", value: league },
              { type: "query" as const, key: "metric", value: metric },
            ],
            missing: without("season", "tour"),
            destination: `/rankings/overview/${league}${metric === "point" ? "-point" : ""}`,
          }))),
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

import type { MetadataRoute } from "next";
import { siteUrl } from "@/lib/site";

/**
 * Bulk AI training crawlers and aggressive SEO scrapers that burn serverless
 * Active CPU crawling combinatorial player/match pages without bringing users.
 */
const BLOCKED_BOTS = [
  "Reflectionbot",
  "GPTBot",
  "ClaudeBot",
  "Claude-Web",
  "anthropic-ai",
  "CCBot",
  "Bytespider",
  "Amazonbot",
  "PerplexityBot",
  "Meta-ExternalAgent",
  "Meta-ExternalFetcher",
  "Google-Extended",
  "Applebot-Extended",
  "PetalBot",
  "SemrushBot",
  "AhrefsBot",
  "MJ12bot",
  "DotBot",
  "BLEXBot",
  "DataForSeoBot",
];

export default function robots(): MetadataRoute.Robots {
  const base = siteUrl();
  return {
    rules: [
      {
        userAgent: BLOCKED_BOTS,
        disallow: "/",
      },
      {
        userAgent: "*",
        allow: "/",
        disallow: [
          "/api/",
          "/compare?",
          "/players?",
          "/schedule?",
          "/rankings?",
          "/teams/players?",
          "/teams/matches?",
          "/matches/*?",
          "/players/*?",
        ],
      },
    ],
    sitemap: `${base}/sitemap.xml`,
  };
}

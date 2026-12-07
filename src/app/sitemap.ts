import type { MetadataRoute } from "next";
import { calendarEvents } from "@/lib/pba/calendar";
import { siteUrl } from "@/lib/site";

const STATIC_ROUTES: { path: string; changeFrequency: "hourly" | "daily"; priority: number }[] = [
  { path: "", changeFrequency: "hourly", priority: 1.0 },
  { path: "/live", changeFrequency: "hourly", priority: 0.95 },
  { path: "/tournaments", changeFrequency: "daily", priority: 0.9 },
  { path: "/schedule", changeFrequency: "daily", priority: 0.85 },
  { path: "/rankings", changeFrequency: "daily", priority: 0.85 },
  { path: "/players", changeFrequency: "daily", priority: 0.85 },
  { path: "/teams", changeFrequency: "daily", priority: 0.85 },
  { path: "/teams/players", changeFrequency: "daily", priority: 0.75 },
  { path: "/teams/matches", changeFrequency: "daily", priority: 0.75 },
  { path: "/umb", changeFrequency: "hourly", priority: 0.9 },
  { path: "/umb/live", changeFrequency: "hourly", priority: 0.9 },
  { path: "/umb/schedule", changeFrequency: "hourly", priority: 0.9 },
  { path: "/umb/players", changeFrequency: "daily", priority: 0.85 },
  { path: "/umb/rankings", changeFrequency: "daily", priority: 0.85 },
  { path: "/records", changeFrequency: "daily", priority: 0.75 },
  { path: "/compare", changeFrequency: "daily", priority: 0.75 },
  { path: "/news", changeFrequency: "daily", priority: 0.8 },
  { path: "/about", changeFrequency: "daily", priority: 0.6 },
];

export default function sitemap(): MetadataRoute.Sitemap {
  const base = siteUrl();
  const staticEntries: MetadataRoute.Sitemap = STATIC_ROUTES.map((route) => ({
    url: `${base}${route.path}`,
    changeFrequency: route.changeFrequency,
    priority: route.priority,
  }));

  const eventEntries: MetadataRoute.Sitemap = calendarEvents().map((event) => ({
    url: `${base}/schedule/${encodeURIComponent(event.id)}`,
    changeFrequency: event.status === "completed" ? "monthly" : "daily",
    priority: event.status === "live" ? 0.9 : 0.6,
  }));

  return [...staticEntries, ...eventEntries];
}

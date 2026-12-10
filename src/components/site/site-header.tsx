"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { CommandSearch } from "@/components/ui/command-search";
import type { LiveMatch } from "@/lib/pba/live";
import { fetchSharedLiveFeed, getCachedLiveFeed, subscribeLiveFeed } from "@/lib/live-client";
import { LogoLink } from "./wordmark";
import { ThemeToggle } from "./theme-toggle";
import { FollowingPopover } from "./following-popover";
import { TimeModeToggle } from "./kickoff-time";

interface NavItem {
  href: string;
  label: string;
  live?: boolean;
}

const NAV: NavItem[] = [
  { href: "/", label: "Matches" },
  { href: "/live", label: "Live", live: true },
  { href: "/tournaments", label: "Tournaments" },
  { href: "/schedule", label: "Schedule" },
  { href: "/players", label: "Players" },
  { href: "/rankings", label: "Rankings" },
  { href: "/teams", label: "Team League" },
  { href: "/umb", label: "UMB" },
  { href: "/records", label: "Stats" },
  { href: "/news", label: "News" },
];

function isActive(pathname: string, href: string): boolean {
  if (href === "/") return pathname === "/" || pathname.startsWith("/matches/");
  if (href === "/tournaments") return pathname === "/tournaments" || pathname.startsWith("/schedule/");
  if (href === "/schedule") return pathname === "/schedule";
  if (href === "/teams") return pathname === "/teams" || pathname.startsWith("/teams/");
  if (href === "/umb") return pathname === "/umb" || pathname.startsWith("/umb/");
  if (href === "/players") return pathname === "/players" || pathname.startsWith("/players/");
  if (href === "/records") return pathname === "/records" || pathname.startsWith("/records/");
  if (href === "/live") return pathname === "/live";
  return pathname === href || pathname.startsWith(`${href}/`);
}

export function SiteHeader() {
  const pathname = usePathname();
  const [liveMatches, setLiveMatches] = useState<LiveMatch[]>([]);
  const [prefetched, setPrefetched] = useState<Record<string, true>>({});
  const activeMobileLinkRef = useRef<HTMLAnchorElement | null>(null);
  const warmRoute = (href: string) =>
    setPrefetched((prev) => (prev[href] ? prev : { ...prev, [href]: true }));

  useEffect(() => {
    const cached = getCachedLiveFeed();
    if (cached && cached.reachable !== false) {
      setLiveMatches(cached.matches);
    }
    const unsubscribe = subscribeLiveFeed((feed) => {
      if (feed.reachable !== false) {
        setLiveMatches(feed.matches);
      }
    });
    void fetchSharedLiveFeed();
    return unsubscribe;
  }, []);

  useEffect(() => {
    const el = activeMobileLinkRef.current;
    if (!el || el.offsetParent === null) return;
    el.scrollIntoView({ inline: "center", block: "nearest", behavior: "instant" });
  }, [pathname]);

  const liveCount = liveMatches.length;

  return (
    <header className="sticky top-0 z-40 border-b border-border bg-card/90 backdrop-blur-md">
      <div className="wrap flex h-14 items-center justify-between gap-2 sm:h-16 sm:gap-3">
        <div className="-my-1 -ml-1 flex min-w-0 items-center gap-4 overflow-hidden py-1 pl-1">
          <LogoLink />

          <nav className="hidden min-w-0 items-center gap-0.5 xl:flex" aria-label="Primary navigation">
            {NAV.map((item) => {
              const active = isActive(pathname, item.href);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  prefetch={prefetched[item.href] ? true : undefined}
                  onMouseEnter={() => warmRoute(item.href)}
                  onFocus={() => warmRoute(item.href)}
                  aria-current={active ? "page" : undefined}
                  className={`relative inline-flex h-9 items-center gap-1.5 whitespace-nowrap rounded-lg px-2 text-[13px] font-medium transition-colors 2xl:px-2.5 ${
                    active
                      ? "bg-secondary text-foreground"
                      : "text-muted-foreground hover:bg-accent/60 hover:text-foreground"
                  }`}
                >
                  <span>{item.label}</span>
                  {item.live && liveCount > 0 && (
                    <span className="mono text-xs font-semibold text-red-700 dark:text-red-400">
                      {liveCount}
                      <span className="sr-only"> live matches</span>
                    </span>
                  )}
                </Link>
              );
            })}
          </nav>
        </div>

        <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
          <CommandSearch />
          <FollowingPopover liveMatches={liveMatches} />
          <TimeModeToggle compact />
          <ThemeToggle />
        </div>
      </div>

      <div className="relative border-t border-border bg-card xl:hidden">
        <nav
          className="no-scrollbar mask-fade-r flex items-center gap-1 overflow-x-auto px-3 py-1 pr-10"
          aria-label="Mobile navigation"
        >
          {NAV.map((item) => {
            const active = isActive(pathname, item.href);
            return (
              <Link
                key={item.href}
                ref={active ? activeMobileLinkRef : undefined}
                href={item.href}
                prefetch={prefetched[item.href] ? true : undefined}
                onTouchStart={() => warmRoute(item.href)}
                onMouseEnter={() => warmRoute(item.href)}
                aria-current={active ? "page" : undefined}
                className={`inline-flex h-9 shrink-0 items-center gap-1.5 rounded-md px-2.5 text-xs font-medium whitespace-nowrap transition-colors ${
                  active
                    ? "bg-secondary font-semibold text-foreground"
                    : "text-muted-foreground hover:text-foreground"
                }`}
              >
                <span>{item.label}</span>
                {item.live && liveCount > 0 && (
                  <span className="mono text-[11px] font-semibold text-red-700 dark:text-red-400">
                    {liveCount}
                    <span className="sr-only"> live matches</span>
                  </span>
                )}
              </Link>
            );
          })}
        </nav>
      </div>
    </header>
  );
}

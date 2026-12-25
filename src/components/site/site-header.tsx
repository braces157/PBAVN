"use client";

import Link from "@/components/ui/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { ChevronDown, Menu, X } from "lucide-react";
import { CommandSearch } from "@/components/ui/command-search";
import type { LiveMatch } from "@/lib/pba/live";
import { fetchSharedLiveFeed, getCachedLiveFeed, subscribeLiveFeed } from "@/lib/live-client";
import { publicPathname } from "./nav-path";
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
  { href: "/tournaments", label: "Tournaments" },
  { href: "/players", label: "Players" },
  { href: "/rankings", label: "Rankings" },
  { href: "/teams", label: "Team League" },
  { href: "/umb", label: "UMB" },
  { href: "/news", label: "News" },
];

function isActive(pathname: string, href: string): boolean {
  if (href === "/") return pathname === "/" || pathname.startsWith("/matches/");
  if (href === "/tournaments") return pathname === "/tournaments" || /^\/schedule(\/|$)/.test(pathname);
  if (href === "/schedule") return pathname === "/schedule";
  if (href === "/rankings") return /^\/(rankings|records)(\/|$)/.test(pathname);
  if (href === "/teams") return pathname === "/teams" || pathname.startsWith("/teams/");
  if (href === "/umb") return pathname === "/umb" || pathname.startsWith("/umb/");
  if (href === "/players") return pathname === "/players" || pathname.startsWith("/players/");
  if (href === "/records") return pathname === "/records" || pathname.startsWith("/records/");
  if (href === "/live") return pathname === "/live";
  return pathname === href || pathname.startsWith(`${href}/`);
}

const MOBILE_PRIMARY_NAV: NavItem[] = [
  { href: "/", label: "Matches" },
  { href: "/live", label: "Live", live: true },
  { href: "/tournaments", label: "Events" },
  { href: "/players", label: "Players" },
];
const MOBILE_PRIMARY_HREFS = new Set(MOBILE_PRIMARY_NAV.map((item) => item.href));
const MOBILE_MORE_NAV: NavItem[] = [
  ...NAV.filter((item) => !MOBILE_PRIMARY_HREFS.has(item.href)),
  { href: "/schedule", label: "Calendar" },
  { href: "/records", label: "Stats" },
  { href: "/compare", label: "Compare" },
  { href: "/about", label: "About & Rules" },
];

/** The phone tab bar is the main way around, so it is fetched ahead once the page is done. */
function useIdleAfterLoad(): boolean {
  const [ready, setReady] = useState(false);
  useEffect(() => {
    const connection = (navigator as Navigator & { connection?: { saveData?: boolean; effectiveType?: string } }).connection;
    if (connection?.saveData || (connection?.effectiveType && connection.effectiveType !== "4g")) return;
    let timer: ReturnType<typeof setTimeout>;
    const arm = () => {
      timer = setTimeout(() => setReady(true), 1500);
    };
    if (document.readyState === "complete") arm();
    else window.addEventListener("load", arm, { once: true });
    return () => {
      clearTimeout(timer);
      window.removeEventListener("load", arm);
    };
  }, []);
  return ready;
}

export function SiteHeader() {
  const pathname = publicPathname(usePathname());
  const [liveMatches, setLiveMatches] = useState<LiveMatch[]>([]);
  const [mobileMoreOpen, setMobileMoreOpen] = useState(false);
  const warmTabs = useIdleAfterLoad();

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
    setMobileMoreOpen(false);
  }, [pathname]);

  const moreHasActive = MOBILE_MORE_NAV.some((item) => isActive(pathname, item.href));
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
                  aria-current={active ? "page" : undefined}
                  className={`relative inline-flex h-9 items-center gap-1.5 whitespace-nowrap rounded-lg px-1.5 text-xs font-medium transition-colors ${
                    active
                      ? "bg-secondary text-foreground"
                      : "text-muted-foreground hover:bg-accent/60 hover:text-foreground"
                  }`}
                >
                  <span>{item.label}</span>
                </Link>
              );
            })}
          </nav>
        </div>

        <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
          <Link
            href="/live"
            aria-current={pathname === "/live" ? "page" : undefined}
            className={`hidden h-9 items-center gap-1.5 rounded-lg border px-2.5 text-xs font-medium transition-colors hover:no-underline xl:inline-flex ${
              liveCount > 0
                ? "border-red-600/40 bg-red-600/10 text-red-700 hover:bg-red-600/15 hover:text-red-700 dark:text-red-400 dark:hover:text-red-400"
                : pathname === "/live"
                  ? "border-foreground/30 bg-secondary text-foreground"
                  : "border-border text-muted-foreground hover:bg-accent hover:text-foreground"
            }`}
          >
            <span
              className={`size-1.5 rounded-full ${liveCount > 0 ? "bg-red-500" : "bg-muted-foreground/50"}`}
              aria-hidden="true"
            />
            Live
            {liveCount > 0 && (
              <span className="mono font-semibold">
                {liveCount}
                <span className="sr-only"> live matches</span>
              </span>
            )}
          </Link>
          <CommandSearch />
          <FollowingPopover liveMatches={liveMatches} />
          <TimeModeToggle compact />
          <ThemeToggle />
        </div>
      </div>

      <div className="relative border-t border-border bg-card xl:hidden">
        <nav
          className="wrap flex items-center justify-between gap-1 py-1"
          aria-label="Mobile navigation"
        >
          <div className="flex min-w-0 flex-1 items-center gap-0.5 sm:gap-1">
            {MOBILE_PRIMARY_NAV.map((item) => {
              const active = isActive(pathname, item.href);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  prefetch={warmTabs ? null : false}
                  aria-current={active ? "page" : undefined}
                  className={`inline-flex h-9 shrink-0 items-center gap-1 rounded-md px-1.5 text-[12px] font-medium whitespace-nowrap transition-colors min-[375px]:px-2 min-[375px]:text-xs sm:px-2.5 ${
                    active
                      ? "bg-secondary font-semibold text-foreground"
                      : "text-muted-foreground hover:text-foreground"
                  }`}
                >
                  <span>{item.label}</span>
                  {item.live && liveCount > 0 && (
                    <span className="mono text-[12px] font-semibold text-red-700 dark:text-red-400">
                      {liveCount}
                      <span className="sr-only"> live matches</span>
                    </span>
                  )}
                </Link>
              );
            })}
          </div>
          <button
            type="button"
            onClick={() => setMobileMoreOpen((v) => !v)}
            aria-expanded={mobileMoreOpen}
            aria-controls="mobile-more-nav"
            className={`inline-flex h-9 shrink-0 cursor-pointer items-center gap-1 rounded-md border px-2 text-[12px] font-medium whitespace-nowrap transition-colors min-[375px]:px-2.5 min-[375px]:text-xs ${
              mobileMoreOpen || moreHasActive
                ? "border-foreground/30 bg-secondary font-semibold text-foreground"
                : "border-border bg-background text-foreground hover:bg-accent"
            }`}
          >
            {mobileMoreOpen ? (
              <X className="size-3.5" aria-hidden="true" />
            ) : (
              <Menu className="size-3.5" aria-hidden="true" />
            )}
            <span>More</span>
            <ChevronDown
              className={`size-3 transition-transform ${mobileMoreOpen ? "rotate-180" : ""}`}
              aria-hidden="true"
            />
          </button>
        </nav>

        {mobileMoreOpen && (
          <nav
            id="mobile-more-nav"
            aria-label="More sections"
            className="border-t border-border bg-card px-3 py-2.5 shadow-lg"
          >
            <div className="wrap grid grid-cols-2 gap-1.5 sm:grid-cols-4">
              {MOBILE_MORE_NAV.map((item) => {
                const active = isActive(pathname, item.href);
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    onClick={() => setMobileMoreOpen(false)}
                    aria-current={active ? "page" : undefined}
                    className={`inline-flex min-h-10 items-center justify-between rounded-lg border px-3 text-xs font-medium transition-colors hover:no-underline ${
                      active
                        ? "border-foreground/30 bg-secondary font-semibold text-foreground"
                        : "border-border bg-background text-foreground hover:bg-accent"
                    }`}
                  >
                    <span>{item.label}</span>
                  </Link>
                );
              })}
            </div>
          </nav>
        )}
      </div>
    </header>
  );
}

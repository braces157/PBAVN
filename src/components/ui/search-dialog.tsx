"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Command } from "cmdk";
import {
  ArrowRight,
  BarChart3,
  Calendar,
  GitCompareArrows,
  Globe,
  Newspaper,
  Radio,
  Search,
  Trophy,
  UserSearch,
  Users,
  X,
} from "lucide-react";
import { flagClass } from "@/lib/flag";
import { circuitTone } from "@/lib/circuit-tone";
import { squeezeSearchText } from "@/lib/player-search";
import { loadSearchIndex, searchPlayers, searchUmbPlayers } from "./search-index-client";
import { Button } from "./button";
import { Badge } from "./badge";
import { SafeImage } from "./safe-image";
import { remoteImageProps } from "@/lib/remote-images";

const QUICK_ROUTES = [
  { href: "/live", label: "Live Arena", hint: "Real-time tables & scorecards", icon: Radio },
  { href: "/tournaments", label: "Tournaments", hint: "Every tour stop, draw & champion", icon: Trophy },
  { href: "/schedule", label: "Schedule", hint: "Daily matches & tour calendar", icon: Calendar },
  { href: "/players", label: "Player Directory", hint: "Browse 1,700+ pros by circuit & nation", icon: UserSearch },
  { href: "/rankings", label: "World Rankings", hint: "PBA, LPBA, World Champ & Q-School cutlines", icon: Trophy },
  { href: "/teams", label: "Team League", hint: "Club standings, rounds & fixtures", icon: Users },
  { href: "/umb", label: "UMB Hub", hint: "World Cups, Championships & live Cuesco tables", icon: Globe },
  { href: "/umb/schedule", label: "UMB Country Schedule", hint: "Filter UMB schedules by country & player", icon: Calendar },
  { href: "/umb/players", label: "UMB Players", hint: "1,000+ international 3-cushion pros & profiles", icon: UserSearch },
  { href: "/umb/rankings", label: "UMB WorldPlayers Rankings", hint: "Official UMB world rankings & crossover links", icon: Trophy },
  { href: "/compare", label: "Head-to-Head Compare", hint: "Compare any two pros side by side", icon: GitCompareArrows },
  { href: "/records", label: "Season Stats & Awards", hint: "Averages, high runs, Perfect Q & leaders", icon: BarChart3 },
  { href: "/news", label: "Newsroom", hint: "Press dispatches & galleries", icon: Newspaper },
];

function circuitLabel(code: string): string {
  const upper = (code || "").trim().toUpperCase();
  if (upper === "PBA1") return "PBA";
  if (upper === "LPBA1") return "LPBA";
  if (upper === "PBA2" || upper === "DRM") return "Dream";
  if (upper === "PBA3" || upper === "CHL") return "Challenge";
  if (upper === "TLG") return "Team";
  return upper || "PBA";
}

function initialsOf(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0] ?? ""}${parts[parts.length - 1][0] ?? ""}`.toUpperCase();
}

function isSafeHttpsUrl(url: string | null | undefined): url is string {
  return Boolean(url && /^https:\/\//i.test(url.trim()));
}

function filterRoutes(query: string) {
  const needle = squeezeSearchText(query);
  if (!needle) return QUICK_ROUTES;
  return QUICK_ROUTES.filter(
    (item) =>
      squeezeSearchText(item.label).includes(needle) ||
      squeezeSearchText(item.hint).includes(needle) ||
      squeezeSearchText(item.href).includes(needle),
  );
}

export default function SearchContents({
  term, setTerm, close,
}: {
  term: string;
  setTerm: (value: string) => void;
  close: (navigating?: boolean) => void;
}) {
  const router = useRouter();
  const [index, setIndex] = useState<Awaited<ReturnType<typeof loadSearchIndex>> | null>(null);
  const [error, setError] = useState(false);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const rows = index?.rows;
  const umbRows = index?.umbRows;

  const loadIndex = useCallback(() => {
    setError(false);
    loadSearchIndex().then(setIndex, () => setError(true));
  }, []);

  useEffect(loadIndex, [loadIndex]);

  const trimmed = term.trim();
  const isPlayerQuery = /[가-힣]/.test(trimmed) ? trimmed.length >= 1 : trimmed.length >= 2;
  const pbaAll = useMemo(() => (rows ? searchPlayers(rows, term, 10) : []), [rows, term]);
  const umbAll = useMemo(() => (umbRows ? searchUmbPlayers(umbRows, term, 10) : []), [umbRows, term]);
  const hasBothGroups = pbaAll.length > 0 && umbAll.length > 0;
  const matches = hasBothGroups ? pbaAll.slice(0, 6) : pbaAll;
  const umbMatches = hasBothGroups ? umbAll.slice(0, 6) : umbAll;
  const matchedRoutes = useMemo(() => filterRoutes(term), [term]);
  const indexedTotal = (rows?.length ?? 0) + (umbRows?.length ?? 0);

  const navigate = (href: string) => {
    close(true);
    router.push(href);
  };

  return (
    <Command
      shouldFilter={false}
      onKeyDown={(event) => {
        if (event.key === "Escape") {
          event.preventDefault();
          event.stopPropagation();
          close();
        }
      }}
      className="flex min-h-0 flex-1 flex-col overflow-hidden bg-popover text-popover-foreground"
    >
      <div className="flex items-center gap-2 border-b border-border px-3.5">
        <Search className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
        <Command.Input
          autoFocus
          ref={inputRef}
          value={term}
          onValueChange={setTerm}
          placeholder="Search PBA & UMB players, pages…"
          className="flex h-12 w-full bg-transparent text-sm text-foreground outline-none placeholder:text-muted-foreground focus:outline-none focus-visible:outline-none"
        />
        {term.length > 0 && (
          <button
            type="button"
            onClick={() => {
              setTerm("");
              inputRef.current?.focus();
            }}
            aria-label="Clear search"
            className="inline-flex min-h-10 min-w-10 shrink-0 cursor-pointer items-center justify-center rounded-md text-muted-foreground transition-colors hover:text-foreground sm:min-h-7 sm:min-w-7"
          >
            <X className="size-4" aria-hidden="true" />
          </button>
        )}
        <kbd className="mono hidden shrink-0 rounded border border-border bg-secondary px-1.5 py-0.5 text-[12px] text-muted-foreground sm:inline-block">
          ESC
        </kbd>
        <button
          type="button"
          onClick={() => close()}
          aria-label="Close search"
          className="inline-flex min-h-10 min-w-10 shrink-0 cursor-pointer items-center justify-center rounded-md text-muted-foreground transition-colors hover:text-foreground sm:hidden"
        >
          <X className="size-4" aria-hidden="true" />
        </button>
      </div>

      <Command.List className="min-h-0 flex-1 overflow-y-auto p-2 sm:max-h-[380px]">
        {isPlayerQuery ? (
          <>
            {error ? (
              <div className="py-6 text-center">
                <p className="text-sm text-muted-foreground">Could not load the player directory.</p>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="mt-2.5 min-h-9 sm:min-h-8"
                  onClick={loadIndex}
                >
                  Retry
                </Button>
              </div>
            ) : !index ? (
              <div className="py-6 text-center text-xs text-muted-foreground">
                Indexing player directory…
              </div>
            ) : (
              <>
                {matches.length > 0 && (
                  <Command.Group
                    heading="PBA Players"
                    className="[&_[cmdk-group-heading]]:px-2 [&_[cmdk-group-heading]]:py-1.5 [&_[cmdk-group-heading]]:text-[12px] [&_[cmdk-group-heading]]:font-medium [&_[cmdk-group-heading]]:text-muted-foreground"
                  >
                    {matches.map((row) => {
                      const tone = circuitTone(row.l);
                      return (
                        <Command.Item
                          key={row.c}
                          value={`pba-${row.c} ${row.e} ${row.k}`}
                          onSelect={() => navigate(`/players/${row.c}`)}
                          className="flex min-h-11 cursor-pointer items-center justify-between gap-3 rounded-lg px-2.5 py-2 text-sm aria-selected:bg-accent sm:min-h-0"
                        >
                          <div className="flex min-w-0 items-center gap-2.5">
                            <span className="inline-grid size-7 shrink-0 place-items-center rounded-full bg-secondary text-[12px] font-semibold text-foreground">
                              {initialsOf(row.e || row.k)}
                            </span>
                            <div className="min-w-0">
                              <div className="flex items-center gap-1.5">
                                {row.n && <i className={flagClass(row.n)} aria-hidden="true" />}
                                <span className="truncate font-medium text-foreground">{row.e || row.k}</span>
                              </div>
                              {row.k && <div className="truncate text-xs text-muted-foreground">{row.k}</div>}
                            </div>
                          </div>
                          <div className="flex shrink-0 items-center gap-1.5">
                            {row.r && row.r > 0 ? (
                              <span className="mono text-[12px] font-medium text-muted-foreground">#{row.r}</span>
                            ) : null}
                            <Badge variant="outline" className={`text-[12px] ${tone.badge}`}>
                              {circuitLabel(row.l)}
                            </Badge>
                          </div>
                        </Command.Item>
                      );
                    })}
                  </Command.Group>
                )}

                {umbMatches.length > 0 && (
                  <Command.Group
                    heading="UMB Players"
                    className="[&_[cmdk-group-heading]]:px-2 [&_[cmdk-group-heading]]:py-1.5 [&_[cmdk-group-heading]]:text-[12px] [&_[cmdk-group-heading]]:font-medium [&_[cmdk-group-heading]]:text-muted-foreground"
                  >
                    {umbMatches.map((player) => (
                      <Command.Item
                        key={`umb-${player.id}`}
                        value={`umb-${player.id} ${player.nameEn} ${player.nameKo}`}
                        onSelect={() => navigate(player.href)}
                        className="flex min-h-11 cursor-pointer items-center justify-between gap-3 rounded-lg px-2.5 py-2 text-sm aria-selected:bg-accent sm:min-h-0"
                      >
                        <div className="flex min-w-0 items-center gap-2.5">
                          <span className="relative inline-grid size-7 shrink-0 place-items-center overflow-hidden rounded-full bg-secondary text-[12px] font-semibold text-foreground">
                            <span aria-hidden="true">{initialsOf(player.nameEn || player.nameKo)}</span>
                            {isSafeHttpsUrl(player.photoUrl) && (
                              <SafeImage
                                {...remoteImageProps(player.photoUrl, 28)}
                                alt=""
                                revealOnLoad
                                className="absolute inset-0 z-10 size-full object-cover object-top"
                                fallback={null}
                              />
                            )}
                          </span>
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5">
                              {player.nation && <i className={flagClass(player.nation)} aria-hidden="true" />}
                              <span className="truncate font-medium text-foreground">
                                {player.nameEn || player.nameKo}
                              </span>
                              {player.nameKo && (
                                <span className="hidden truncate text-xs text-muted-foreground sm:inline">
                                  {player.nameKo}
                                </span>
                              )}
                            </div>
                            <div className="mono truncate text-[12px] text-muted-foreground">
                              {player.subtitle}
                            </div>
                          </div>
                        </div>
                        <Badge
                          variant="outline"
                          className="shrink-0 border-emerald-500/30 bg-emerald-500/10 text-[12px] text-emerald-700 dark:text-emerald-300"
                        >
                          UMB
                        </Badge>
                      </Command.Item>
                    ))}
                  </Command.Group>
                )}
              </>
            )}

            {matchedRoutes.length > 0 && (
              <Command.Group
                heading="Pages"
                className="[&_[cmdk-group-heading]]:px-2 [&_[cmdk-group-heading]]:py-1.5 [&_[cmdk-group-heading]]:text-[12px] [&_[cmdk-group-heading]]:font-medium [&_[cmdk-group-heading]]:text-muted-foreground"
              >
                {matchedRoutes.map((item) => {
                  const Icon = item.icon;
                  return (
                    <Command.Item
                      key={item.href}
                      value={`page-${item.label}`}
                      onSelect={() => navigate(item.href)}
                      className="flex min-h-11 cursor-pointer items-center justify-between gap-3 rounded-lg px-2.5 py-2 text-sm aria-selected:bg-accent sm:min-h-0"
                    >
                      <div className="flex items-center gap-2.5">
                        <Icon className="size-4 text-muted-foreground" aria-hidden="true" />
                        <span className="font-medium text-foreground">{item.label}</span>
                      </div>
                      <span className="hidden text-xs text-muted-foreground sm:inline">{item.hint}</span>
                    </Command.Item>
                  );
                })}
              </Command.Group>
            )}

            {index && matches.length === 0 && umbMatches.length === 0 && matchedRoutes.length === 0 && (
              <div className="py-8 text-center">
                <p className="text-sm text-muted-foreground">No players or pages found for “{trimmed}”.</p>
                <Button
                  variant="link"
                  size="sm"
                  className="mt-1"
                  onClick={() => navigate(`/players?q=${encodeURIComponent(trimmed)}`)}
                >
                  Browse full directory <ArrowRight className="size-3.5" />
                </Button>
              </div>
            )}
          </>
        ) : (
          <>
            {trimmed.length === 1 && (
              <p className="px-2.5 py-1.5 text-xs text-muted-foreground">
                Type at least 2 letters to search players.
              </p>
            )}
            <Command.Group
              heading="Quick Navigation"
              className="[&_[cmdk-group-heading]]:px-2 [&_[cmdk-group-heading]]:py-1.5 [&_[cmdk-group-heading]]:text-[12px] [&_[cmdk-group-heading]]:font-medium [&_[cmdk-group-heading]]:text-muted-foreground"
            >
              {matchedRoutes.map((item) => {
                const Icon = item.icon;
                return (
                  <Command.Item
                    key={item.href}
                    value={item.label}
                    onSelect={() => navigate(item.href)}
                    className="flex min-h-11 cursor-pointer items-center justify-between gap-3 rounded-lg px-2.5 py-2 text-sm aria-selected:bg-accent sm:min-h-0"
                  >
                    <div className="flex items-center gap-2.5">
                      <Icon className="size-4 text-muted-foreground" aria-hidden="true" />
                      <span className="font-medium text-foreground">{item.label}</span>
                    </div>
                    <span className="hidden text-xs text-muted-foreground sm:inline">{item.hint}</span>
                  </Command.Item>
                );
              })}
            </Command.Group>
          </>
        )}
      </Command.List>

      <div className="hidden items-center justify-between border-t border-border bg-secondary/30 px-3.5 py-2 text-[12px] text-muted-foreground sm:flex">
        <span>↑↓ navigate · ↵ open · Esc close</span>
        {indexedTotal > 0 && (
          <span className="mono">{indexedTotal.toLocaleString("en-US")} players</span>
        )}
      </div>
    </Command>
  );
}

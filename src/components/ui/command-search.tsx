"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Command } from "cmdk";
import {
  ArrowRight,
  BarChart3,
  Calendar,
  GitCompareArrows,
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
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "./dialog";
import { Button } from "./button";
import { Badge } from "./badge";

interface IndexRow {
  c: string;
  e: string;
  k: string;
  l: string;
  r?: number;
  n?: string;
}

const QUICK_ROUTES = [
  { href: "/live", label: "Live Arena", hint: "Real-time tables & scorecards", icon: Radio },
  { href: "/tournaments", label: "Tournaments", hint: "Every tour stop, draw & champion", icon: Trophy },
  { href: "/schedule", label: "Schedule", hint: "Daily matches & tour calendar", icon: Calendar },
  { href: "/players", label: "Player Directory", hint: "Browse 1,700+ pros by circuit & nation", icon: UserSearch },
  { href: "/rankings", label: "World Rankings", hint: "PBA, LPBA, World Champ & Q-School cutlines", icon: Trophy },
  { href: "/teams", label: "Team League", hint: "Club standings, rounds & fixtures", icon: Users },
  { href: "/compare", label: "Head-to-Head Compare", hint: "Compare any two pros side by side", icon: GitCompareArrows },
  { href: "/records", label: "Season Stats & Awards", hint: "Averages, high runs, Perfect Q & leaders", icon: BarChart3 },
  { href: "/news", label: "Newsroom", hint: "Press dispatches & galleries", icon: Newspaper },
];

const TIER_BONUS: Record<string, number> = {
  PBA1: 28,
  LPBA1: 26,
  PBA2: 10,
  PBA3: 4,
};

function circuitLabel(code: string): string {
  const upper = (code || "").trim().toUpperCase();
  if (upper === "PBA1") return "PBA";
  if (upper === "LPBA1") return "LPBA";
  if (upper === "PBA2" || upper === "DRM") return "Dream";
  if (upper === "PBA3" || upper === "CHL") return "Challenge";
  if (upper === "TLG") return "Team";
  return upper || "PBA";
}

function squeeze(value: string): string {
  return value
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .normalize("NFC")
    .replace(/[^a-z0-9가-힣]/g, "");
}

interface IndexedRow {
  row: IndexRow;
  en: string;
  ko: string;
  family: string;
  code: string;
}

function buildSearchIndex(rows: IndexRow[]): IndexedRow[] {
  return rows.map((row) => ({
    row,
    en: squeeze(row.e),
    ko: squeeze(row.k),
    family: squeeze(row.e.split(/\s+/).pop() ?? ""),
    code: squeeze(row.c),
  }));
}

function searchPlayers(indexed: IndexedRow[], query: string): IndexRow[] {
  const needle = squeeze(query);
  const isHangul = /[가-힣]/.test(needle);
  if (needle.length < (isHangul ? 1 : 2)) return [];
  const scored: { row: IndexRow; score: number }[] = [];
  for (const item of indexed) {
    const { row, en, ko, family, code } = item;
    let score = 0;
    if (ko === needle) score = 140;
    else if (family === needle) score = 120;
    else if (ko.startsWith(needle)) score = 115;
    else if (family.startsWith(needle)) score = 110;
    else if (en === needle) score = 135;
    else if (en.startsWith(needle)) score = 95;
    else if (en.includes(needle) || ko.includes(needle)) score = 60;
    else if (code.startsWith(needle)) score = 45;
    if (score > 0) {
      const tier = TIER_BONUS[row.l] ?? 0;
      const rankBoost = row.r && row.r > 0 ? Math.max(0, 32 - Math.log2(row.r + 1) * 5.2) : 0;
      scored.push({ row, score: score + tier + rankBoost - Math.min(row.e.length, 40) * 0.05 });
    }
  }
  return scored
    .sort((a, b) => b.score - a.score || (a.row.r || 9999) - (b.row.r || 9999) || a.row.e.localeCompare(b.row.e))
    .slice(0, 10)
    .map((x) => x.row);
}

function filterRoutes(query: string) {
  const needle = squeeze(query);
  if (!needle) return QUICK_ROUTES;
  return QUICK_ROUTES.filter(
    (item) =>
      squeeze(item.label).includes(needle) ||
      squeeze(item.hint).includes(needle) ||
      squeeze(item.href).includes(needle),
  );
}

export function CommandSearch() {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [term, setTerm] = useState("");
  const [rows, setRows] = useState<IndexedRow[] | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(false);
  const inFlightRef = useRef(false);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const lastFocusRef = useRef<HTMLElement | null>(null);
  const navigatingRef = useRef(false);

  const loadIndex = useCallback(async () => {
    if (rows !== null || inFlightRef.current) return;
    inFlightRef.current = true;
    setLoading(true);
    setError(false);
    try {
      const res = await fetch("/api/search-index");
      if (res.ok) {
        const data = (await res.json()) as { rows?: IndexRow[] };
        if (Array.isArray(data.rows)) {
          setRows(buildSearchIndex(data.rows));
          return;
        }
      }
      setError(true);
    } catch {
      setError(true);
    } finally {
      inFlightRef.current = false;
      setLoading(false);
    }
  }, [rows]);

  const handleOpenChange = useCallback((next: boolean) => {
    if (next) {
      lastFocusRef.current =
        document.activeElement instanceof HTMLElement ? document.activeElement : null;
      navigatingRef.current = false;
    }
    setOpen(next);
  }, []);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      const inField =
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.tagName === "SELECT" ||
          target.isContentEditable);
      const isCmdK = event.key.toLowerCase() === "k" && (event.metaKey || event.ctrlKey) && !event.altKey;
      const isSlash = event.key === "/" && !inField && !event.metaKey && !event.ctrlKey && !event.altKey;
      if (isCmdK || isSlash) {
        event.preventDefault();
        setOpen((prev) => {
          if (!prev) {
            lastFocusRef.current =
              document.activeElement instanceof HTMLElement ? document.activeElement : null;
            navigatingRef.current = false;
          }
          return !prev;
        });
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  useEffect(() => {
    if (open) void loadIndex();
    else setTerm("");
  }, [open, loadIndex]);

  const trimmed = term.trim();
  const isPlayerQuery = /[가-힣]/.test(trimmed) ? trimmed.length >= 1 : trimmed.length >= 2;
  const matches = useMemo(() => (rows ? searchPlayers(rows, term) : []), [rows, term]);
  const matchedRoutes = useMemo(() => filterRoutes(term), [term]);

  const navigate = (href: string) => {
    navigatingRef.current = true;
    setOpen(false);
    setTerm("");
    router.push(href);
  };

  return (
    <>
      <Button
        type="button"
        variant="outline"
        onClick={() => handleOpenChange(true)}
        onMouseEnter={() => void loadIndex()}
        onFocus={() => void loadIndex()}
        className="hidden h-9 w-[210px] justify-between px-3 text-xs font-normal text-muted-foreground sm:inline-flex xl:w-[196px] 2xl:w-[220px]"
        aria-label="Search players"
      >
        <span className="inline-flex min-w-0 items-center gap-1.5">
          <Search className="size-3.5 shrink-0" />
          <span className="truncate">Search players…</span>
        </span>
        <kbd className="mono pointer-events-none inline-flex h-5 shrink-0 items-center gap-0.5 rounded border border-border bg-secondary px-1.5 text-[10px] font-medium text-muted-foreground">
          ⌘K
        </kbd>
      </Button>

      <Button
        type="button"
        variant="outline"
        size="icon"
        onClick={() => handleOpenChange(true)}
        onMouseEnter={() => void loadIndex()}
        onFocus={() => void loadIndex()}
        className="h-10 w-10 sm:hidden"
        aria-label="Search players"
        title="Search players"
      >
        <Search className="size-4" />
      </Button>

      <Dialog open={open} onOpenChange={handleOpenChange}>
        <DialogContent
          className="p-0"
          onCloseAutoFocus={(event) => {
            if (!navigatingRef.current && lastFocusRef.current) {
              event.preventDefault();
              lastFocusRef.current.focus();
            }
          }}
        >
          <DialogTitle className="sr-only">Search PBA players and pages</DialogTitle>
          <DialogDescription className="sr-only">
            Type a player name in English or Korean, or jump to a section.
          </DialogDescription>
          <Command
            shouldFilter={false}
            className="flex min-h-0 flex-1 flex-col overflow-hidden bg-popover text-popover-foreground"
          >
            <div className="flex items-center gap-2 border-b border-border px-3.5">
              <Search className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
              <Command.Input
                ref={inputRef}
                value={term}
                onValueChange={setTerm}
                placeholder="Search players, pages…"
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
              <kbd className="mono hidden shrink-0 rounded border border-border bg-secondary px-1.5 py-0.5 text-[10px] text-muted-foreground sm:inline-block">
                ESC
              </kbd>
              <button
                type="button"
                onClick={() => handleOpenChange(false)}
                aria-label="Close search"
                className="inline-flex min-h-10 min-w-10 shrink-0 cursor-pointer items-center justify-center rounded-md text-muted-foreground transition-colors hover:text-foreground sm:hidden"
              >
                <X className="size-4" aria-hidden="true" />
              </button>
            </div>

            <Command.List className="min-h-0 flex-1 overflow-y-auto p-2 sm:max-h-[380px]">
              {isPlayerQuery ? (
                <>
                  {error && !rows ? (
                    <div className="py-6 text-center">
                      <p className="text-sm text-muted-foreground">Could not load the player directory.</p>
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        className="mt-2.5 min-h-9 sm:min-h-8"
                        onClick={() => void loadIndex()}
                      >
                        Retry
                      </Button>
                    </div>
                  ) : loading && !rows ? (
                    <div className="py-6 text-center text-xs text-muted-foreground">
                      Indexing player directory…
                    </div>
                  ) : matches.length > 0 ? (
                    <Command.Group
                      heading="Players"
                      className="[&_[cmdk-group-heading]]:px-2 [&_[cmdk-group-heading]]:py-1.5 [&_[cmdk-group-heading]]:text-[11px] [&_[cmdk-group-heading]]:font-medium [&_[cmdk-group-heading]]:text-muted-foreground"
                    >
                      {matches.map((row) => {
                        const tone = circuitTone(row.l);
                        return (
                          <Command.Item
                            key={row.c}
                            value={`${row.e} ${row.k} ${row.c}`}
                            onSelect={() => navigate(`/players/${row.c}`)}
                            className="flex min-h-11 cursor-pointer items-center justify-between gap-3 rounded-lg px-2.5 py-2 text-sm aria-selected:bg-accent sm:min-h-0"
                          >
                            <div className="flex min-w-0 items-center gap-2.5">
                              <span className="inline-grid size-7 shrink-0 place-items-center rounded-full bg-secondary text-[11px] font-semibold text-foreground">
                                {(row.e || row.k)
                                  .split(/\s+/)
                                  .slice(0, 2)
                                  .map((p) => p[0])
                                  .join("")
                                  .toUpperCase()}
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
                                <span className="mono text-[11px] font-medium text-muted-foreground">#{row.r}</span>
                              ) : null}
                              <Badge variant="outline" className={`text-[10px] ${tone.badge}`}>
                                {circuitLabel(row.l)}
                              </Badge>
                            </div>
                          </Command.Item>
                        );
                      })}
                    </Command.Group>
                  ) : null}

                  {matchedRoutes.length > 0 && (
                    <Command.Group
                      heading="Pages"
                      className="[&_[cmdk-group-heading]]:px-2 [&_[cmdk-group-heading]]:py-1.5 [&_[cmdk-group-heading]]:text-[11px] [&_[cmdk-group-heading]]:font-medium [&_[cmdk-group-heading]]:text-muted-foreground"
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

                  {!loading && !error && matches.length === 0 && matchedRoutes.length === 0 && (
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
                    className="[&_[cmdk-group-heading]]:px-2 [&_[cmdk-group-heading]]:py-1.5 [&_[cmdk-group-heading]]:text-[11px] [&_[cmdk-group-heading]]:font-medium [&_[cmdk-group-heading]]:text-muted-foreground"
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

            <div className="hidden items-center justify-between border-t border-border bg-secondary/30 px-3.5 py-2 text-[11px] text-muted-foreground sm:flex">
              <span>↑↓ navigate · ↵ open · Esc close</span>
              {rows && <span className="mono">{rows.length.toLocaleString("en-US")} players</span>}
            </div>
          </Command>
        </DialogContent>
      </Dialog>
    </>
  );
}

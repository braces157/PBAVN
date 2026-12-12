"use client";

import { useCallback, useEffect, useMemo, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { ArrowLeftRight, Search, X } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { scorePlayerMatch, squeezeSearchText } from "@/lib/player-search";

interface IndexRow {
  c: string;
  e: string;
  k: string;
  l: string;
  r?: number;
  n?: string;
}

const TIER_BONUS: Record<string, number> = {
  PBA1: 28,
  LPBA1: 26,
  PBA2: 10,
  PBA3: 4,
};

const CIRCUIT_LABELS: Record<string, string> = {
  PBA1: "PBA",
  LPBA1: "LPBA",
  PBA2: "Dream",
  PBA3: "Challenge",
  PBA9: "PBA",
  LPBA9: "LPBA",
};

function circuitLabel(code: string): string {
  return CIRCUIT_LABELS[code] ?? code;
}

function rankMatches(rows: IndexRow[], query: string): IndexRow[] {
  const needle = squeezeSearchText(query);
  const isHangul = /[가-힣]/.test(needle);
  if (needle.length < (isHangul ? 1 : 2)) return [];
  const scored: { row: IndexRow; score: number }[] = [];
  for (const row of rows) {
    const score = scorePlayerMatch(query, { en: row.e, ko: row.k, code: row.c });
    if (score > 0) {
      const tier = TIER_BONUS[row.l] ?? 0;
      const rankBoost = row.r && row.r > 0 ? Math.max(0, 32 - Math.log2(row.r + 1) * 5.2) : 0;
      scored.push({ row, score: score + tier + rankBoost - Math.min(row.e.length, 40) * 0.05 });
    }
  }
  return scored
    .sort((a, b) => b.score - a.score || (a.row.r || 9999) - (b.row.r || 9999) || a.row.e.localeCompare(b.row.e))
    .slice(0, 8)
    .map((x) => x.row);
}

interface PickerValue {
  code: string;
  label: string;
}

function PlayerAutocomplete({
  id,
  placeholder,
  ariaLabel,
  value,
  excludeCode,
  rows,
  loading,
  onFocusLoad,
  onChange,
  onSelectOption,
}: {
  id: string;
  placeholder: string;
  ariaLabel: string;
  value: PickerValue;
  excludeCode?: string;
  rows: IndexRow[] | null;
  loading: boolean;
  onFocusLoad: () => void;
  onChange: (next: PickerValue) => void;
  onSelectOption?: (next: PickerValue) => void;
}) {
  const [open, setOpen] = useState(false);
  const [cursor, setCursor] = useState(0);
  const wrapRef = useRef<HTMLDivElement>(null);

  const matches = useMemo(
    () => (rows ? rankMatches(rows, value.label) : []),
    [rows, value.label],
  );

  const firstEnabledIdx = useMemo(
    () => matches.findIndex((row) => !excludeCode || row.c !== excludeCode),
    [matches, excludeCode],
  );

  useEffect(() => {
    setCursor(firstEnabledIdx);
  }, [value.label, firstEnabledIdx]);

  useEffect(() => {
    const onOutside = (e: MouseEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener("mousedown", onOutside);
    return () => document.removeEventListener("mousedown", onOutside);
  }, []);

  const showDropdown =
    open && (/[가-힣]/.test(value.label) ? value.label.trim().length >= 1 : value.label.trim().length >= 2);
  const listboxId = `${id}-listbox`;
  const hasRenderedListbox = showDropdown && !(loading && !rows) && matches.length > 0;
  const activeOptionId =
    hasRenderedListbox && cursor >= 0 && matches[cursor] && (!excludeCode || matches[cursor].c !== excludeCode)
      ? `${id}-option-${matches[cursor].c}`
      : undefined;

  return (
    <div ref={wrapRef} className="relative">
      <div className="relative flex items-center">
        <Search className="pointer-events-none absolute left-2.5 size-3.5 text-muted-foreground" aria-hidden="true" />
        <input
          id={id}
          type="text"
          role="combobox"
          value={value.label}
          autoComplete="off"
          placeholder={placeholder}
          aria-label={ariaLabel}
          aria-expanded={hasRenderedListbox}
          aria-controls={hasRenderedListbox ? listboxId : undefined}
          aria-activedescendant={activeOptionId}
          aria-autocomplete="list"
          onFocus={() => {
            onFocusLoad();
            setOpen(true);
          }}
          onChange={(e) => {
            onFocusLoad();
            setOpen(true);
            onChange({ code: "", label: e.target.value });
          }}
          onKeyDown={(e) => {
            if (!showDropdown) return;
            if (e.key === "Escape") {
              setOpen(false);
              return;
            }
            if (matches.length === 0) return;
            if (e.key === "ArrowDown" || e.key === "ArrowUp") {
              e.preventDefault();
              if (firstEnabledIdx < 0) return;
              const step = e.key === "ArrowDown" ? 1 : -1;
              setCursor((current) => {
                const start = current < 0 ? (step === 1 ? -1 : 0) : current;
                for (let i = 1; i <= matches.length; i += 1) {
                  const next = (start + step * i + matches.length) % matches.length;
                  if (!excludeCode || matches[next].c !== excludeCode) return next;
                }
                return firstEnabledIdx;
              });
            } else if (e.key === "Enter" && !value.code) {
              const picked = cursor >= 0 ? matches[cursor] : undefined;
              if (picked && (!excludeCode || picked.c !== excludeCode)) {
                e.preventDefault();
                const next = { code: picked.c, label: picked.e || picked.k };
                onChange(next);
                onSelectOption?.(next);
                setOpen(false);
              }
            }
          }}
          className="h-10 w-full rounded-md border border-border bg-background pl-8 pr-10 text-xs text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-1 focus:ring-ring sm:h-9 sm:pr-8"
        />
        {value.label && (
          <button
            type="button"
            onClick={() => onChange({ code: "", label: "" })}
            aria-label={`Clear ${ariaLabel}`}
            className="absolute right-0 top-1/2 grid h-10 w-10 -translate-y-1/2 cursor-pointer place-items-center rounded-md text-muted-foreground hover:text-foreground sm:right-1 sm:h-7 sm:w-7"
          >
            <X className="size-3.5" aria-hidden="true" />
          </button>
        )}
      </div>

      {showDropdown && (
        <div className="absolute left-0 right-0 top-full z-40 mt-1 overflow-hidden rounded-lg border border-border bg-popover shadow-lg">
          {loading && !rows ? (
            <p className="px-3 py-3 text-xs text-muted-foreground">Loading player directory…</p>
          ) : matches.length === 0 ? (
            <p className="px-3 py-3 text-xs text-muted-foreground">No matching player found.</p>
          ) : (
            <ul
              id={listboxId}
              role="listbox"
              aria-label={`${ariaLabel} suggestions`}
              className="max-h-64 divide-y divide-border/50 overflow-y-auto py-1"
            >
              {matches.map((row, idx) => {
                const disabled = Boolean(excludeCode && row.c === excludeCode);
                return (
                  <li
                    key={row.c}
                    id={`${id}-option-${row.c}`}
                    role="option"
                    aria-selected={!disabled && idx === cursor}
                    aria-disabled={disabled || undefined}
                    onMouseDown={(e) => {
                      e.preventDefault();
                      if (disabled) return;
                      const next = { code: row.c, label: row.e || row.k };
                      onChange(next);
                      onSelectOption?.(next);
                      setOpen(false);
                    }}
                    onMouseEnter={() => {
                      if (!disabled) setCursor(idx);
                    }}
                    className={`flex min-h-10 w-full items-center justify-between gap-2 px-3 py-2 text-left text-xs transition-colors sm:min-h-0 ${
                      disabled
                        ? "cursor-not-allowed opacity-50"
                        : idx === cursor
                          ? "cursor-pointer bg-accent text-accent-foreground"
                          : "cursor-pointer hover:bg-accent/60"
                    }`}
                  >
                    <span className="min-w-0">
                      <span className="block truncate font-medium text-foreground">{row.e || row.k}</span>
                      {row.k && <span className="block truncate text-[11px] text-muted-foreground">{row.k}</span>}
                    </span>
                    <span className="flex shrink-0 items-center gap-1.5">
                      {disabled ? (
                        <Badge variant="secondary" className="text-[10px]">
                          Selected
                        </Badge>
                      ) : (
                        <>
                          {row.r && row.r > 0 ? (
                            <span className="mono text-[10.5px] text-muted-foreground">#{row.r}</span>
                          ) : null}
                          <Badge variant="outline" className="text-[10px]">
                            {circuitLabel(row.l)}
                          </Badge>
                        </>
                      )}
                    </span>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}

export function ComparePicker({
  initialA,
  initialB,
  seasonParam,
}: {
  initialA: PickerValue;
  initialB: PickerValue;
  seasonParam?: string;
}) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [p1, setP1] = useState<PickerValue>(initialA);
  const [p2, setP2] = useState<PickerValue>(initialB);
  const [error, setError] = useState<string | null>(null);
  const [rows, setRows] = useState<IndexRow[] | null>(null);
  const [loading, setLoading] = useState(false);
  const inFlightRef = useRef(false);

  useEffect(() => {
    setP1(initialA);
    setError(null);
  }, [initialA.code, initialA.label]);

  useEffect(() => {
    setP2(initialB);
    setError(null);
  }, [initialB.code, initialB.label]);

  const loadIndex = useCallback(async () => {
    if (rows !== null || inFlightRef.current) return;
    inFlightRef.current = true;
    setLoading(true);
    try {
      const res = await fetch("/api/search-index");
      if (res.ok) {
        const data = (await res.json()) as { rows?: IndexRow[] };
        if (Array.isArray(data.rows)) setRows(data.rows);
      }
    } catch {
      // ignore transient error
    } finally {
      inFlightRef.current = false;
      setLoading(false);
    }
  }, [rows]);

  const navigateWith = useCallback(
    (next1: PickerValue, next2: PickerValue) => {
      const params = new URLSearchParams();
      if (seasonParam) params.set("season", seasonParam);
      const code1 =
        next1.code || (rows && next1.label.trim() ? rankMatches(rows, next1.label)[0]?.c ?? "" : "");
      const code2 =
        next2.code || (rows && next2.label.trim() ? rankMatches(rows, next2.label)[0]?.c ?? "" : "");
      if (
        (code1 && code2 && code1 === code2) ||
        (!code1 && !code2 && next1.label.trim() && squeezeSearchText(next1.label) === squeezeSearchText(next2.label))
      ) {
        setError("Select two different players to compare.");
        return;
      }
      setError(null);
      if (code1) params.set("a", code1);
      else if (next1.label.trim()) params.set("q1", next1.label.trim());
      if (code2) params.set("b", code2);
      else if (next2.label.trim()) params.set("q2", next2.label.trim());
      startTransition(() => {
        router.push(`/compare${params.toString() ? `?${params.toString()}` : ""}`);
      });
    },
    [rows, router, seasonParam],
  );

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    navigateWith(p1, p2);
  };

  const swap = () => {
    const next1 = p2;
    const next2 = p1;
    setP1(next1);
    setP2(next2);
    setError(null);
    if (next1.code && next2.code && next1.code !== next2.code) {
      navigateWith(next1, next2);
    }
  };

  const hasPendingDraft =
    p1.code !== initialA.code ||
    p2.code !== initialB.code ||
    p1.label.trim() !== initialA.label.trim() ||
    p2.label.trim() !== initialB.label.trim();

  return (
    <form onSubmit={submit} className="max-w-2xl">
      <div className="grid gap-2 sm:grid-cols-[1fr_auto_1fr_auto]">
        <PlayerAutocomplete
          id="compare-p1"
          placeholder="Player one (English or Korean)…"
          ariaLabel="First player"
          value={p1}
          excludeCode={p2.code || undefined}
          rows={rows}
          loading={loading}
          onFocusLoad={() => void loadIndex()}
          onChange={(next) => {
            setP1(next);
            setError(null);
          }}
          onSelectOption={(next) => {
            if (next.code && p2.code && next.code !== p2.code) {
              navigateWith(next, p2);
            }
          }}
        />
        <button
          type="button"
          onClick={swap}
          title="Swap players"
          aria-label="Swap players"
          className="inline-flex h-10 w-full cursor-pointer items-center justify-center gap-1.5 rounded-md border border-border bg-background px-3 text-xs font-medium text-muted-foreground transition-colors hover:bg-accent hover:text-foreground sm:h-9 sm:w-9 sm:px-0"
        >
          <ArrowLeftRight className="size-3.5" aria-hidden="true" />
          <span className="sm:hidden">Swap players</span>
        </button>
        <PlayerAutocomplete
          id="compare-p2"
          placeholder="Player two (English or Korean)…"
          ariaLabel="Second player"
          value={p2}
          excludeCode={p1.code || undefined}
          rows={rows}
          loading={loading}
          onFocusLoad={() => void loadIndex()}
          onChange={(next) => {
            setP2(next);
            setError(null);
          }}
          onSelectOption={(next) => {
            if (p1.code && next.code && p1.code !== next.code) {
              navigateWith(p1, next);
            }
          }}
        />
        <button
          type="submit"
          aria-busy={isPending}
          className="inline-flex h-10 cursor-pointer items-center justify-center rounded-md bg-primary px-4 text-xs font-medium text-primary-foreground transition-colors hover:bg-primary/90 sm:h-9"
        >
          {isPending ? "Comparing…" : "Compare"}
        </button>
      </div>
      {isPending && (
        <p role="status" className="mt-2 text-xs font-medium text-muted-foreground">
          Loading comparison for {p1.label || "Player one"} vs {p2.label || "Player two"}…
        </p>
      )}
      {!isPending && !error && hasPendingDraft && (p1.label.trim() || p2.label.trim()) && (
        <p role="status" className="mt-2 text-xs text-muted-foreground">
          {p1.code && !p2.code
            ? `Selected ${p1.label} — choose Player two to load head-to-head stats.`
            : !p1.code && p2.code
              ? `Selected ${p2.label} — choose Player one to load head-to-head stats.`
              : "Selection updated — click Compare to refresh head-to-head stats."}
        </p>
      )}
      {error && (
        <p role="alert" className="mt-2 text-xs font-medium text-destructive">
          {error}
        </p>
      )}
    </form>
  );
}

"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { cn } from "@/lib/utils";

export interface FilterChipItem {
  value: string;
  label: string;
  href: string;
  count?: number;
  title?: string;
}

export function FilterChips({
  label,
  items,
  active,
  scrollable,
  autoPrefetchAdjacent = false,
  mono = false,
  className,
}: {
  label: string;
  items: FilterChipItem[];
  active: string;
  scrollable?: boolean;
  autoPrefetchAdjacent?: boolean;
  mono?: boolean;
  className?: string;
}) {
  const [prefetched, setPrefetched] = useState<Record<string, true>>({});
  const [pendingValue, setPendingValue] = useState<string | null>(null);
  const navRef = useRef<HTMLElement | null>(null);
  const activeRef = useRef<HTMLAnchorElement | null>(null);

  useEffect(() => {
    setPendingValue(null);
  }, [active, items]);

  useEffect(() => {
    if (pendingValue === null) return;
    const timer = setTimeout(() => setPendingValue(null), 4000);
    return () => clearTimeout(timer);
  }, [pendingValue]);

  // Center the active chip horizontally inside overflow containers without scrolling the window vertically.
  useEffect(() => {
    const nav = navRef.current;
    const el = activeRef.current;
    if (!nav || !el || nav.scrollWidth <= nav.clientWidth) return;
    const navRect = nav.getBoundingClientRect();
    const elRect = el.getBoundingClientRect();
    if (navRect.width === 0 || elRect.width === 0) return;
    const delta = elRect.left - navRect.left - (navRect.width - elRect.width) / 2;
    nav.scrollLeft += delta;
  }, [active]);

  // After initial paint settles, prefetch All-Time and immediately adjacent seasons
  // so clicking the most common season toggles swaps in 0ms from the Router Cache.
  useEffect(() => {
    if (!autoPrefetchAdjacent || items.length <= 1) return;
    const activeIdx = items.findIndex((i) => i.value === active);
    const targets: string[] = [];
    const allItem = items.find((i) => i.value === "all" && i.value !== active);
    if (allItem) targets.push(allItem.href);
    if (activeIdx > 0) targets.push(items[activeIdx - 1].href);
    if (activeIdx >= 0 && activeIdx + 1 < items.length) targets.push(items[activeIdx + 1].href);
    if (activeIdx === -1 && items[0]) targets.push(items[0].href);
    if (targets.length === 0) return;

    const timer = setTimeout(() => {
      setPrefetched((prev) => {
        let changed = false;
        const next = { ...prev };
        for (const href of targets) {
          if (!next[href]) {
            next[href] = true;
            changed = true;
          }
        }
        return changed ? next : prev;
      });
    }, 350);
    return () => clearTimeout(timer);
  }, [active, autoPrefetchAdjacent, items]);

  const warm = (href: string) =>
    setPrefetched((prev) => (prev[href] ? prev : { ...prev, [href]: true }));

  const displayedActive = pendingValue ?? active;

  return (
    <nav
      ref={navRef}
      aria-label={label}
      className={cn(
        "inline-flex w-full min-w-0 max-w-full items-center gap-0.5 rounded-lg bg-secondary p-1 sm:w-auto",
        scrollable
          ? "no-scrollbar mask-fade-r flex-nowrap overflow-x-auto pr-4 sm:flex-wrap sm:overflow-visible sm:pr-1 sm:[mask-image:none]"
          : "flex-wrap",
        className,
      )}
    >
      {items.map((option) => {
        const isCurrent = option.value === active;
        const isActive = option.value === displayedActive;
        const isPending = pendingValue === option.value && option.value !== active;
        const tooltip = option.title ?? (option.label.length > 22 ? option.label : undefined);
        return (
          <Link
            key={option.value || "all"}
            ref={isCurrent ? activeRef : undefined}
            href={option.href}
            scroll={false}
            title={tooltip}
            prefetch={prefetched[option.href] ? true : undefined}
            onMouseEnter={() => warm(option.href)}
            onFocus={() => warm(option.href)}
            onTouchStart={() => warm(option.href)}
            onClick={() => {
              if (option.value !== active) setPendingValue(option.value);
            }}
            aria-current={isCurrent ? "page" : undefined}
            className={cn(
              "inline-flex min-h-10 shrink-0 items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-medium whitespace-nowrap transition-all hover:no-underline sm:min-h-8 sm:py-1",
              mono && "font-mono tabular-nums",
              isActive
                ? "bg-card text-foreground shadow-xs"
                : "text-muted-foreground hover:text-foreground",
              isPending && "opacity-75",
            )}
          >
            <span className="max-w-[200px] truncate">{option.label}</span>
            {typeof option.count === "number" && (
              <span className="mono text-[11px] text-muted-foreground">
                {option.count}
              </span>
            )}
          </Link>
        );
      })}
    </nav>
  );
}

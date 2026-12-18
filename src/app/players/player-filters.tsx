"use client";

import { useState, type ReactNode } from "react";
import { ChevronDown, SlidersHorizontal } from "lucide-react";

export function PlayerFilters({ chips, children }: { chips: string[]; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="rounded-lg max-sm:border max-sm:border-border max-sm:bg-secondary/40">
      <button
        type="button"
        className="flex min-h-10 w-full items-center justify-between gap-2 px-3 py-2 text-xs font-medium sm:hidden"
        aria-expanded={open}
        aria-controls="player-filters"
        onClick={() => setOpen(!open)}
      >
        <span className="inline-flex shrink-0 items-center gap-2">
          <SlidersHorizontal className="size-3.5 text-muted-foreground" aria-hidden="true" />
          Filters &amp; Sort
          {chips.length > 0 && (
            <span className="rounded-md bg-foreground px-1.5 py-0.5 font-mono text-[10.5px] font-semibold text-background">
              {chips.length}
            </span>
          )}
        </span>
        <span className="ml-auto truncate text-[11px] text-muted-foreground">{chips.join(" · ")}</span>
        <ChevronDown className={`size-3.5 shrink-0 transition-transform ${open ? "rotate-180" : ""}`} aria-hidden="true" />
      </button>
      <div id="player-filters" className={open ? "max-sm:border-t max-sm:border-border max-sm:px-3 max-sm:py-2.5" : "hidden sm:block"}>
        {children}
      </div>
    </div>
  );
}

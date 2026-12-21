import { useRef } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { splitPlayerName } from "@/lib/format";
import type { HomeLiveCard } from "./home-types";

export function FeaturedTableRail({ liveCards, selectedKey, onSelectKey }: {
  liveCards: HomeLiveCard[];
  selectedKey: string;
  onSelectKey: (key: string) => void;
}) {
  const railRef = useRef<HTMLDivElement>(null);
  const scrollTables = (dir: -1 | 1) => {
    railRef.current?.scrollBy({ left: dir * 240, behavior: "smooth" });
  };

  return (
    <div className="relative flex items-center px-3 pt-1 pb-2.5">
      {liveCards.length > 3 && (
        <button
          type="button"
          onClick={() => scrollTables(-1)}
          aria-label="Scroll live tables left"
          className="mr-1.5 hidden size-8 shrink-0 cursor-pointer items-center justify-center rounded-md bg-black/45 text-zinc-200 ring-1 ring-white/15 backdrop-blur-md transition-colors hover:bg-white/10 hover:text-white sm:inline-flex"
        >
          <ChevronLeft className="size-4" />
        </button>
      )}
      <div
        ref={railRef}
        className="no-scrollbar mask-fade-r flex min-w-0 flex-1 items-center gap-1.5 overflow-x-auto pr-8"
        role="group"
        aria-label="Live tables"
      >
        {liveCards.map((m, idx) => {
          const active = m.key === selectedKey;
          const sA = m.sides[0];
          const sB = m.sides[1];
          const pA = sA?.points ?? sA?.setsWon ?? 0;
          const pB = sB?.points ?? sB?.setsWon ?? 0;
          return (
            <button
              key={m.key}
              type="button"
              aria-pressed={active}
              onClick={() => onSelectKey(m.key)}
              className={`mono inline-flex min-h-[38px] shrink-0 cursor-pointer items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium backdrop-blur-md transition-colors sm:min-h-[32px] sm:px-2.5 sm:py-1 ${
                active
                  ? "bg-white/15 text-white ring-1 ring-white/25"
                  : "bg-black/45 text-zinc-200 ring-1 ring-white/15 hover:bg-white/10 hover:text-white"
              }`}
            >
              <span className="text-zinc-300">T{idx + 1}</span>
              <span className="font-sans">{splitPlayerName(sA?.name ?? "P1").surname}</span>
              <span
                className={`rounded bg-black/60 px-1.5 py-0.5 font-semibold ${
                  active ? "text-red-400" : "text-zinc-200"
                }`}
              >
                {pA}–{pB}
              </span>
              <span className="font-sans">{splitPlayerName(sB?.name ?? "P2").surname}</span>
            </button>
          );
        })}
      </div>
      {liveCards.length > 3 && (
        <button
          type="button"
          onClick={() => scrollTables(1)}
          aria-label="Scroll live tables right"
          className="ml-1.5 hidden size-8 shrink-0 cursor-pointer items-center justify-center rounded-md bg-black/45 text-zinc-200 ring-1 ring-white/15 backdrop-blur-md transition-colors hover:bg-white/10 hover:text-white sm:inline-flex"
        >
          <ChevronRight className="size-4" />
        </button>
      )}
    </div>
  );
}

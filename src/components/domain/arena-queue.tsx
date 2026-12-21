import Link from "next/link";
import { formatKickoffDisplay, useTimeMode } from "@/lib/prefs";
import { type LiveArenaUpcomingItem } from "./arena-model";
import { displaySideName } from "./arena-model";

export function ArenaQueue({ nextBatch }: {
  nextBatch: LiveArenaUpcomingItem[];
}) {
  const { timeMode, hydrated: timeHydrated } = useTimeMode();
  return (
    <div className="mt-5 grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-4" aria-label="Queued next session tables">
      {nextBatch.map((item, idx) => {
        const isTeam = item.circuit === "TLG" || item.circuit === "TEAM";
        return (
          <Link
            key={item.key}
            href={item.href}
            className="block rounded-xl border border-zinc-800 bg-zinc-900/50 p-3.5 transition-colors hover:border-zinc-700 hover:bg-zinc-900"
          >
            <div className="mb-2 flex items-center justify-between text-[11px] font-medium text-zinc-400">
              <span className="text-amber-400">Table {idx + 1} · {item.circuit}</span>
              {(() => {
                const kickoff = formatKickoffDisplay(item.clock, {
                  mode: timeMode,
                  hydrated: timeHydrated,
                });
                return (
                  <span className="mono text-zinc-200" title={kickoff.title} suppressHydrationWarning>
                    {kickoff.primary}
                  </span>
                );
              })()}
            </div>
            <div className="truncate text-sm font-medium text-white">
              {displaySideName(item.home, isTeam, "Player 1")}
            </div>
            <div className="mt-0.5 truncate text-sm font-medium text-zinc-300">
              {displaySideName(item.away, isTeam, "Player 2")}
            </div>
            <div className="mt-1.5 text-[11px] text-zinc-400">{item.round}</div>
          </Link>
        );
      })}
    </div>
  );
}

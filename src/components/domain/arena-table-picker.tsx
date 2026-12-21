import { Radio } from "lucide-react";
import type { LiveMatch } from "@/lib/pba/live";
import { inferActiveLiveSide } from "@/lib/match";
import { PlayerAvatar, TeamLogo } from "@/components/ui/avatar";
import { displaySideName } from "./arena-model";

export function ArenaTablePicker({ matches, selectedKey, onSelect }: {
  matches: LiveMatch[];
  selectedKey?: string;
  onSelect: (key: string) => void;
}) {
  return (
    <div
      className="no-scrollbar mask-fade-r mt-5 flex flex-nowrap gap-2.5 overflow-x-auto pr-6 pb-1 snap-x snap-mandatory sm:grid sm:grid-cols-2 sm:overflow-visible sm:pr-0 sm:pb-0 sm:[mask-image:none] lg:grid-cols-4"
      role="group"
      aria-label="Active tables"
    >
      {matches.map((m, idx) => {
        const a = m.sides[0];
        const b = m.sides[1];
        const isTeam = Boolean(m.competition);
        const sA = m.fixtureScore ? m.fixtureScore[0] : a?.setsWon ?? 0;
        const sB = m.fixtureScore ? m.fixtureScore[1] : b?.setsWon ?? 0;
        const pA = a?.points ?? sA;
        const pB = b?.points ?? sB;
        const isSelected = selectedKey === m.key;
        const tabActiveSide = m.activeSide ?? inferActiveLiveSide(m.sides);
        return (
          <button
            key={m.key}
            type="button"
            aria-pressed={isSelected}
            onClick={() => onSelect(m.key)}
            className={`w-[236px] shrink-0 snap-start cursor-pointer rounded-xl border p-3.5 text-left transition-colors sm:w-auto sm:shrink ${
              isSelected
                ? "border-amber-500/60 bg-zinc-900 text-white"
                : "border-zinc-800 bg-zinc-900/50 text-zinc-200 hover:border-zinc-700 hover:bg-zinc-900"
            }`}
          >
            <div className="mb-2 flex items-center justify-between text-[11px] font-medium text-zinc-400">
              <span className="inline-flex items-center gap-1.5 text-zinc-200">
                <Radio className="size-3 text-red-400" />
                {isTeam ? m.venue || "Team Arena" : `Table ${idx + 1}`}
              </span>
              <span className="mono">{m.latestSet.setNo > 0 ? `Set ${m.latestSet.setNo}` : "In Play"}</span>
            </div>
            <div className="flex items-center justify-between gap-2 text-sm">
              <span className="flex min-w-0 items-center gap-2">
                {isTeam ? (
                  <TeamLogo
                    src={a?.logo}
                    name={displaySideName(a?.name, isTeam, "Player 1")}
                    size="xs"
                  />
                ) : (
                  <PlayerAvatar
                    src={a?.photo}
                    name={displaySideName(a?.name, isTeam, "Player 1")}
                    size="xs"
                    className="border-zinc-700 bg-zinc-800 text-zinc-300"
                  />
                )}
                <span className="truncate font-medium">
                  {displaySideName(a?.name, isTeam, "Player 1")}
                </span>
                {tabActiveSide === 0 && (
                  <svg
                    viewBox="0 0 8 10"
                    className="h-2.5 w-2 shrink-0 fill-amber-400"
                    aria-label="Currently at the table"
                  >
                    <title>{`At table (Inning ${a?.innings || 1})`}</title>
                    <polygon points="8,0 0,5 8,10" />
                  </svg>
                )}
              </span>
              <span className="mono shrink-0 text-xs font-semibold text-white">
                {pA} <span className="text-[10.5px] font-normal text-zinc-400">pts · {sA}s</span>
              </span>
            </div>
            <div className="mt-1.5 flex items-center justify-between gap-2 text-sm">
              <span className="flex min-w-0 items-center gap-2">
                {isTeam ? (
                  <TeamLogo
                    src={b?.logo}
                    name={displaySideName(b?.name, isTeam, "Player 2")}
                    size="xs"
                  />
                ) : (
                  <PlayerAvatar
                    src={b?.photo}
                    name={displaySideName(b?.name, isTeam, "Player 2")}
                    size="xs"
                    className="border-zinc-700 bg-zinc-800 text-zinc-300"
                  />
                )}
                <span className="truncate font-medium">
                  {displaySideName(b?.name, isTeam, "Player 2")}
                </span>
                {tabActiveSide === 1 && (
                  <svg
                    viewBox="0 0 8 10"
                    className="h-2.5 w-2 shrink-0 fill-amber-400"
                    aria-label="Currently at the table"
                  >
                    <title>{`At table (Inning ${b?.innings || 1})`}</title>
                    <polygon points="8,0 0,5 8,10" />
                  </svg>
                )}
              </span>
              <span className="mono shrink-0 text-xs font-semibold text-white">
                {pB} <span className="text-[10.5px] font-normal text-zinc-400">pts · {sB}s</span>
              </span>
            </div>
          </button>
        );
      })}
    </div>
  );
}

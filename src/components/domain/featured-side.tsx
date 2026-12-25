import Link from "@/components/ui/link";
import { normalizeNationCode } from "@/lib/flag";
import { splitPlayerName } from "@/lib/format";
import { ballsOf } from "@/lib/ball";
import type { HomeLiveCard } from "./home-types";
import { StageAvatar } from "./stage-avatar";

export function FeaturedSide({ featured, index, leading }: {
  featured: HomeLiveCard;
  index: 0 | 1;
  leading: boolean;
}) {
  const left = index === 0;
  const side = featured.sides[index];
  const label = side?.name ?? (left ? "Player 1" : "Player 2");
  const name = splitPlayerName(label);
  const nation = normalizeNationCode(side?.nation);
  const average =
    side?.average != null
      ? side.average.toFixed(3)
      : side?.points != null && side?.innings && side.innings > 0
        ? (side.points / side.innings).toFixed(3)
        : null;
  return (
    <div className={left
      ? "flex min-w-0 items-center justify-center gap-2.5 sm:justify-end"
      : "flex min-w-0 items-center justify-center gap-2.5 sm:flex-row-reverse sm:justify-end"}>
      <StageAvatar
        name={label}
        photo={side?.photo}
        logo={side?.logo}
        memCode={side?.memCode}
        isTeam={featured.isTeam}
        leading={leading}
        atTable={featured.activeSide === index}
        ballTone={ballsOf(featured.sides)[index]}
      />
      <div className={`min-w-0 text-left${left ? " sm:text-right" : ""}`}>
        <span className="block min-h-[15px] truncate text-xs font-normal text-zinc-300/90 drop-shadow-[0_1px_10px_rgba(0,0,0,0.9)]">
          {name.given || "\u00A0"}
        </span>
        {side?.memCode ? (
          <Link
            prefetch={false}
            href={`/players/${encodeURIComponent(side.memCode)}`}
            className="block break-words text-base font-semibold uppercase leading-tight tracking-[0.02em] text-white drop-shadow-[0_2px_14px_rgba(0,0,0,0.85)] transition-colors hover:text-amber-300 sm:text-[18px] xl:text-[20px]"
          >
            {name.surname}
          </Link>
        ) : (
          <span className="block break-words text-base font-semibold uppercase leading-tight tracking-[0.02em] text-white drop-shadow-[0_2px_14px_rgba(0,0,0,0.85)] sm:text-[18px] xl:text-[20px]">
            {name.surname}
          </span>
        )}
        <div className={`mono mt-0.5 flex items-center justify-start gap-1.5 whitespace-nowrap text-xs text-zinc-300 drop-shadow-[0_1px_10px_rgba(0,0,0,0.9)] sm:mt-1${left ? " sm:justify-end" : ""}`}>
          <span
            className={ballsOf(featured.sides)[index] === "white"
              ? "inline-block size-2 rounded-full bg-[#fbfaf6] shadow-[0_0_5px_rgba(255,255,255,0.6)] ring-1 ring-black/40"
              : "inline-block size-2 rounded-full bg-[#fbbf24] shadow-[0_0_5px_rgba(251,191,36,0.6)] ring-1 ring-black/40"}
            title={ballsOf(featured.sides)[index] === "white" ? "White cue ball" : "Yellow cue ball"}
            aria-hidden="true"
          />
          {nation && (
            <span className="font-medium tracking-[0.12em] text-zinc-200">
              {nation}
            </span>
          )}
        </div>
        {(average || side?.highRun != null) && (
          <div className={`mono mt-1 hidden items-center justify-start gap-3 whitespace-nowrap text-xs drop-shadow-[0_1px_10px_rgba(0,0,0,0.9)] sm:flex${left ? " sm:justify-end" : ""}`}>
            {average && (
              <span className="whitespace-nowrap">
                <span className="font-normal text-zinc-300 sm:text-zinc-400">AVG</span>{" "}
                <span className="font-medium text-zinc-100">{average}</span>
              </span>
            )}
            {side?.highRun != null && (
              <span className="whitespace-nowrap">
                <span className="font-normal text-zinc-300 sm:text-zinc-400">HR</span>{" "}
                <span className="font-medium text-zinc-100">{side.highRun}</span>
              </span>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

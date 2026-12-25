import Link from "@/components/ui/link";
import { leagueByCode, winRate, type Player } from "@/lib/normalize";
import { average, cleanPlayerName, percent, pick } from "@/lib/format";
import { PlayerAvatar, NationPlate } from "@/components/ui/media";
import { Chip, cn } from "@/components/ui/primitives";

export function CompareCard({
  player,
  code,
  query,
  label,
  tone,
}: {
  player: Player | null;
  code: string | null;
  query?: string;
  label: string;
  tone: "carom" | "gold";
}) {
  if (!player) {
    return (
      <div className="flex min-h-[108px] items-center justify-center rounded-xl border border-border bg-card p-4">
        <p className="text-xs text-muted-foreground">
          {code
            ? `No player found for ${code}`
            : query
              ? `No player matched “${query}”`
              : `${label} — select a player above to compare`}
        </p>
      </div>
    );
  }

  const league = leagueByCode(player.league);

  return (
    <Link
      prefetch={false}
      href={`/players/${player.code}`}
      className={cn(
        "group flex items-center gap-3.5 rounded-xl border border-border bg-card p-4 transition-colors hover:bg-accent/40 hover:no-underline",
        tone === "carom" ? "border-l-2 border-l-emerald-500" : "border-l-2 border-l-amber-500",
      )}
    >
      <PlayerAvatar path={player.photoPath} src={player.photo} name={player.name} size="lg" />
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-1.5">
          <Chip tone={league.tone} className="!text-[12px]">
            {league.name}
          </Chip>
          <NationPlate code={player.nation} />
        </div>
        <p className="mt-1.5 truncate text-base font-semibold text-foreground group-hover:underline">
          {cleanPlayerName(pick(player.name, player.nameKo))}
        </p>
        <p className="mt-0.5 font-mono text-xs tabular-nums text-muted-foreground">
          Career · AVG {average(player.average)} · HR {player.highRun} · {percent(winRate(player), 0)} win
        </p>
      </div>
    </Link>
  );
}

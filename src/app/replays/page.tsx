import Link from "next/link";
import { ChevronRight, PlayCircle } from "lucide-react";
import { replayLibrary } from "@/lib/replay-store";

export const revalidate = 300;
export const metadata = { title: "Shot replays" };

export default async function ReplaysPage() {
  const matches = await replayLibrary();
  return (
    <div className="wrap py-6">
      <div className="mx-auto max-w-3xl">
        <p className="text-xs font-medium text-muted-foreground">PBA video archive</p>
        <h1 className="mt-1 text-2xl font-bold tracking-tight">Shot replays</h1>
        <p className="mt-2 text-sm text-muted-foreground">
          Choose a match to explore shots by set and inning. Each linked shot includes the original footage.
          Animations estimate the paths where tracking was clear.
        </p>
        <div className="mt-5 divide-y divide-border overflow-hidden rounded-xl border border-border bg-card">
          {matches.map(({ code, tourTitle, tourCode, names, linked, animated, estimated, predicted, partial }) => (
            <Link key={code} href={`/matches/${code}?tour=${tourCode}#replays`} prefetch={false}
              className="flex items-center gap-3 p-4 hover:bg-secondary/50 hover:no-underline">
              <PlayCircle size={20} className="shrink-0 text-muted-foreground" />
              <div className="flex-1">
                <p className="mb-1 text-xs text-muted-foreground">{tourTitle}</p>
                <h2 className="text-sm font-semibold">{names[0]} <span className="font-normal text-muted-foreground">vs</span> {names[1]}</h2>
                <p className="mt-1 text-xs text-muted-foreground">
                  {animated + predicted + partial}/{linked} linked shots playable · {animated} complete{estimated > 0 && ` (including ${estimated} estimated finishes)`}{predicted > 0 && ` · ${predicted} predicted finishes`}{partial > 0 && ` · ${partial} partial`}
                </p>
              </div>
              <ChevronRight size={16} className="shrink-0 text-muted-foreground" />
            </Link>
          ))}
          {!matches.length && <p className="p-4 text-sm text-muted-foreground">No shot replays are available yet.</p>}
        </div>
      </div>
    </div>
  );
}

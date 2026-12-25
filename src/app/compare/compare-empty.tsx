import Link from "@/components/ui/link";
import { cleanPlayerName, pick } from "@/lib/format";
import { asset, isRealAsset } from "@/lib/pba/http";
import { PlayerAvatar } from "@/components/ui/media";
import { Chip, EmptyState } from "@/components/ui/primitives";
import type { CompareModel } from "./compare-model";

export function CompareEmpty({ model }: { model: CompareModel }) {
  const { q1, q2, suggestions, missedSearch } = model;
  return (
    <div>
      <EmptyState
        title={missedSearch ? "No matching players found" : "Pick two players"}
        description={
          missedSearch
            ? `Could not find player matches for ${[q1 && `“${q1}”`, q2 && `“${q2}”`].filter(Boolean).join(" and ")}. Try another spelling or browse the directory.`
            : "Search by name above — English or Korean — or launch a comparison from any player profile."
        }
        action={
          <Link
            href="/players"
            className="mt-1 inline-flex h-10 items-center rounded-md border border-border bg-background px-3 text-xs font-medium text-foreground transition-colors hover:bg-accent hover:no-underline sm:h-8"
          >
            Browse players
          </Link>
        }
      />
      {suggestions.length > 0 && (
        <section className="mt-8">
          <p className="mb-3 font-mono text-[12px] font-medium uppercase tracking-wider text-muted-foreground">
            Top Ranked Matchups · All-Time H2H
          </p>
          <div className="grid gap-3.5 sm:grid-cols-2">
            {suggestions.map(({ circuit, label, a, b }) => (
              <Link
                key={`${circuit}-${a.MemCode}-${b.MemCode}`}
                href={`/compare?a=${a.MemCode}&b=${b.MemCode}&season=all`}
                className="group flex flex-col gap-2.5 rounded-xl border border-border bg-card p-4 transition-colors hover:bg-accent/40 hover:no-underline"
              >
                <div className="flex items-center justify-between gap-2">
                  <Chip tone={circuit === "LPBA" ? "rose" : "cloth"} className="!px-1.5 !py-0 !text-[12px]">
                    {label}
                  </Chip>
                  <span className="font-mono text-[12px] uppercase tracking-wider text-muted-foreground">
                    All-Time →
                  </span>
                </div>
                <div className="flex flex-col gap-2 sm:grid sm:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] sm:items-center sm:gap-3">
                  <span className="flex min-w-0 items-center gap-2.5">
                    <PlayerAvatar
                      path={a.ImgURL}
                      src={isRealAsset(a.ImgURL) ? asset(a.ImgURL) : null}
                      name={cleanPlayerName(pick(a.PlayerNameEN, a.PlayerNameKO))}
                      size="sm"
                    />
                    <span className="break-words text-sm font-medium leading-snug text-foreground group-hover:underline">
                      {cleanPlayerName(pick(a.PlayerNameEN, a.PlayerNameKO))}
                    </span>
                  </span>
                  <span className="shrink-0 font-mono text-[12px] font-medium uppercase text-muted-foreground sm:text-center">
                    vs
                  </span>
                  <span className="flex min-w-0 items-center gap-2.5 sm:flex-row-reverse">
                    <PlayerAvatar
                      path={b.ImgURL}
                      src={isRealAsset(b.ImgURL) ? asset(b.ImgURL) : null}
                      name={cleanPlayerName(pick(b.PlayerNameEN, b.PlayerNameKO))}
                      size="sm"
                    />
                    <span className="break-words text-sm font-medium leading-snug text-foreground group-hover:underline sm:text-right">
                      {cleanPlayerName(pick(b.PlayerNameEN, b.PlayerNameKO))}
                    </span>
                  </span>
                </div>
              </Link>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}

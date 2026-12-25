import Link from "@/components/ui/link";
import { fmtDate } from "@/lib/format";
import { eventArtUrl } from "@/lib/event-art";
import { SafeImage } from "@/components/ui/safe-image";
import { splitNewsHeadline } from "@/lib/news";
import { HomeRankingsCard } from "@/components/domain/home-rankings-card";
import type { HomeModel } from "./home-model";

export function HomeRightRail({
  pbaRankItems, lpbaRankItems, prizeRankItems, railLeadArticle, railLeadPhoto, railLeadSplit, railListArticles,
}: HomeModel["rightRail"]) {
  return (
    <>
      <HomeRankingsCard pba={pbaRankItems} lpba={lpbaRankItems} prize={prizeRankItems} />

      <section aria-label="PBA Newsroom" className="border-t border-border pt-4">
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-sm font-semibold tracking-tight text-foreground">Latest News</h2>
          <Link
            href="/news"
            className="group/link inline-flex items-center gap-1 text-xs font-medium text-muted-foreground transition-colors duration-150 hover:text-foreground"
          >
            All news
            <span
              aria-hidden="true"
              className="inline-block transition-transform duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover/link:translate-x-0.5"
            >
              →
            </span>
          </Link>
        </div>

        {railLeadArticle && (
          <Link
            href={`/news/${railLeadArticle.seq}`}
            className="group block pb-3.5 text-foreground hover:text-foreground"
          >
            <div className="aspect-[16/10] w-full overflow-hidden rounded-lg bg-zinc-950 ring-1 ring-white/5 transition-shadow duration-300 group-hover:ring-white/20">
              {railLeadPhoto ? (
                <SafeImage
                  src={railLeadPhoto}
                  alt={railLeadArticle.title}
                  className="h-full w-full object-cover object-top transition-transform duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:scale-[1.035]"
                  fallback={
                    <div className="flex h-full w-full items-center justify-center bg-zinc-950 text-xs font-medium text-zinc-400">
                      PBA Newsroom
                    </div>
                  }
                />
              ) : (
                <div className="flex h-full w-full items-center justify-center bg-zinc-950 text-xs font-medium text-zinc-400">
                  PBA Newsroom
                </div>
              )}
            </div>
            <div className="pt-2.5">
              <div className="mono text-[12px] text-muted-foreground">
                {railLeadSplit?.kicker || "Featured"} · {fmtDate(railLeadArticle.date)}
              </div>
              <h3 className="mt-1 line-clamp-3 text-[14.5px] font-semibold leading-snug text-foreground underline decoration-transparent decoration-[1.5px] underline-offset-4 transition-[text-decoration-color] duration-200 group-hover:decoration-foreground/45">
                {railLeadSplit?.headline ?? railLeadArticle.title}
              </h3>
            </div>
          </Link>
        )}

        <div className="divide-y divide-border/80 border-t border-border/80">
          {railListArticles.slice(0, 3).map((art, idx) => {
            const thumb = art.image ? (eventArtUrl(art.image, 256) ?? art.image) : null;
            const split = splitNewsHeadline(art.title);
            return (
              <Link
                key={art.seq}
                href={`/news/${art.seq}`}
                className={`group -mx-1.5 flex items-start gap-3 rounded-lg px-1.5 py-2.5 text-foreground transition-colors duration-150 hover:bg-accent/55 hover:text-foreground ${idx >= 2 ? "max-lg:hidden" : ""}`}
              >
                <div className="relative h-[54px] w-[78px] shrink-0 overflow-hidden rounded-md bg-zinc-950 ring-1 ring-white/5">
                  {thumb ? (
                    <SafeImage
                      src={thumb}
                      alt=""
                      className="h-full w-full object-cover object-top transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:scale-[1.05]"
                      fallback={
                        <div className="flex h-full w-full items-center justify-center bg-zinc-950 text-[12px] font-semibold text-zinc-400">
                          PBA
                        </div>
                      }
                    />
                  ) : (
                    <div className="flex h-full w-full items-center justify-center bg-zinc-950 text-[12px] font-semibold text-zinc-400">
                      PBA
                    </div>
                  )}
                </div>
                <div className="min-w-0 flex-1">
                  <h3 className="line-clamp-3 text-[12.5px] font-medium leading-snug text-foreground underline decoration-transparent decoration-1 underline-offset-3 transition-[text-decoration-color] duration-200 group-hover:decoration-foreground/45">
                    {split.headline}
                  </h3>
                  <p className="mono mt-1 text-[12px] text-muted-foreground">
                    {fmtDate(art.date)}
                  </p>
                </div>
              </Link>
            );
          })}
        </div>
      </section>
    </>
  );
}

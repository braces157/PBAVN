import { Suspense } from "react";
import { translateKoreanTourTitle } from "@/lib/pba/service";
import { cleanDisplayText, grouped, percent, wonCompact, won } from "@/lib/format";
import { Trophy } from "lucide-react";
import { NationPlate } from "@/components/ui/media";
import { KeyValue, Panel, TextLink } from "@/components/ui/primitives";
import type { ProfileModel } from "./profile-model";
import { PlaceTag } from "./stat-primitives";
import { UmbCareerCard } from "./umb-career-card";

export function CareerSidebar({ model }: { model: ProfileModel }) {
  const {
    raw, seasonRank, championships, careerRank, player, league, careerMatches,
    careerEvents, age, seasonTitle, lastName, matchesHref,
  } = model;
  return (
    <aside id="career" className="min-w-0 scroll-mt-24 space-y-4">
      {seasonRank && (
        <Panel title="Season standing" meta={seasonTitle}>
          <div className="grid grid-cols-2 divide-x divide-border/60">
            <div className="px-4 py-3.5">
              <p className="text-[12px] font-medium uppercase tracking-wider text-muted-foreground">Ranking pts</p>
              <p className="mt-1 font-mono text-xl font-semibold leading-none tabular-nums text-foreground">
                {grouped(seasonRank.랭킹포인트)}
              </p>
              <PlaceTag value={seasonRank.랭킹포인트순위} />
            </div>
            <div className="px-4 py-3.5">
              <p className="text-[12px] font-medium uppercase tracking-wider text-muted-foreground">Prize money</p>
              <p className="mt-1 font-mono text-xl font-semibold leading-none tabular-nums text-foreground">
                {wonCompact(seasonRank.상금)}
              </p>
              <PlaceTag value={seasonRank.상금순위} />
            </div>
          </div>
          <dl className="border-t border-border/60 px-4">
            <KeyValue label="Events entered">{grouped(seasonRank.참가대회)}</KeyValue>
            <KeyValue label="Titles">{grouped(seasonRank.우승횟수)}</KeyValue>
          </dl>
        </Panel>
      )}

      <Panel title="Career totals">
        <dl className="px-4">
          {careerRank && <KeyValue label="Events entered">{grouped(careerRank.참가횟수)}</KeyValue>}
          <KeyValue label="Titles">
            <span className="font-semibold text-amber-700 dark:text-amber-400">{grouped(championships.length)}</span>
          </KeyValue>
          {careerEvents > 0 && championships.length > 0 && (
            <KeyValue label="Title rate">
              <span className="font-mono tabular-nums">
                {percent((championships.length / careerEvents) * 100, 1)}
                <span className="text-muted-foreground"> of events</span>
              </span>
            </KeyValue>
          )}
          {careerMatches > 0 && (
            <KeyValue label="Match record">
              <span className="font-mono tabular-nums">
                <span className="text-emerald-700 dark:text-emerald-400">{grouped(player.wins)}W</span>
                <span className="mx-1 text-muted-foreground">–</span>
                <span className="text-rose-700 dark:text-rose-400">{grouped(player.losses)}L</span>
              </span>
            </KeyValue>
          )}
          <KeyValue label="Career prize">
            <span className="font-semibold text-foreground">{won(player.prize)}</span>
          </KeyValue>
          {careerEvents > 0 && player.prize > 0 && (
            <KeyValue label="Prize / event">
              <span className="font-mono tabular-nums">{wonCompact(player.prize / careerEvents)}</span>
            </KeyValue>
          )}
        </dl>
      </Panel>

      {championships.length > 0 && (
        <Panel id="titles" className="scroll-mt-24" title="Titles" meta={championships.length}>
          <ul className="divide-y divide-border/60">
            {championships.map((title, index) => (
              <li
                key={`${title.SeasonCode}-${title.TourTitleEn}-${index}`}
                className="flex items-start gap-2.5 px-4 py-3"
              >
                <span
                  aria-hidden="true"
                  className="mt-0.5 grid h-6 w-6 shrink-0 place-items-center rounded-md bg-amber-500/15 text-amber-700 dark:text-amber-400"
                >
                  <Trophy className="h-3.5 w-3.5" />
                </span>
                <div className="min-w-0">
                  <p className="text-[14px] font-medium leading-snug text-foreground">
                    {cleanDisplayText(title.TourTitleEn) || translateKoreanTourTitle(title.TourTitle)}
                  </p>
                  <p className="mt-0.5 font-mono text-[12px] tabular-nums text-muted-foreground">
                    {title.SeasonTitle}
                  </p>
                </div>
              </li>
            ))}
          </ul>
        </Panel>
      )}

      <Suspense fallback={null}>
        <UmbCareerCard
          nameKo={player.nameKo || null}
          nameEn={cleanDisplayText(raw.PlayerNameEN) || (player.name !== "—" ? player.name : null)}
          nation={player.nation !== "—" ? player.nation : null}
        />
      </Suspense>

      <Panel title="Profile">
        <dl className="px-4">
          {player.nameKo && <KeyValue label="Korean name">{player.nameKo}</KeyValue>}
          <KeyValue label="Nation">
            <NationPlate code={player.nation} />
          </KeyValue>
          {player.birth && (
            <KeyValue label="Born">
              <span className="font-mono tabular-nums">
                {player.birth}
                {age !== null && <span className="text-muted-foreground"> · {age} yrs</span>}
              </span>
            </KeyValue>
          )}
          <KeyValue label="Circuit">{league.name}</KeyValue>
          <KeyValue label="Member code">
            <span className="font-mono tabular-nums">{player.code}</span>
          </KeyValue>
        </dl>
        <div className="flex flex-col gap-1.5 border-t border-border/60 bg-secondary/40 px-4 py-3">
          <TextLink href={matchesHref}>All matches by {lastName}</TextLink>
          <TextLink href={`/compare?a=${player.code}`}>Compare head-to-head</TextLink>
        </div>
      </Panel>
    </aside>
  );
}

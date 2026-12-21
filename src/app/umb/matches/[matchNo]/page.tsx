import { hasFinalResult } from "@/components/domain/umb/umb-live-match-model";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ExternalLink } from "lucide-react";
import { Card } from "@/components/ui/card";
import { UmbSubnav } from "@/components/domain/umb/umb-subnav";
import { UmbLiveMatchCentre } from "@/components/domain/umb/umb-live-match-centre";
import { formatUmbPlayerName } from "@/components/domain/umb/umb-format";
import { loadMatchRecord, loadMatchDetail } from "./match-loader.server";
import { officialComparison } from "./match-model";
import { MatchNavigation } from "./match-navigation";
import { MatchUnavailable } from "./match-unavailable";
import { OfficialScoreboard } from "./official-scoreboard";
import { SetScorecard } from "./set-scorecard";
import { CrossTourLinks } from "@/components/domain/umb/umb-cross-tour-links";
import { MatchComparison } from "@/components/domain/umb/umb-match-comparison";

export const dynamic = "force-dynamic";

const MATCH_NO_RE = /^\d{1,10}$/;
const GAME_NO_RE = /^\d{1,6}$/;

interface PageProps {
  params: Promise<{ matchNo: string }>;
  searchParams: Promise<{ game?: string }>;
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { matchNo } = await params;
  if (!MATCH_NO_RE.test(matchNo)) return { title: "Match not found" };
  const num = Number(matchNo);
  const { record } = await loadMatchRecord(num);

  if (!record || record.players.length < 2) {
    return {
      title: `UMB Match #${num} Detail`,
      description: "Live score, watch link, and per-inning 3-cushion scorecard from UMB / SOOP Billiards.",
      alternates: { canonical: `/umb/matches/${num}` },
    };
  }

  const p1 = record.players[0];
  const p2 = record.players[1];
  const hasFinal = hasFinalResult(record.players);
  const scorePart = hasFinal || p1.score > 0 || p2.score > 0 ? ` (${p1.score}–${p2.score})` : "";
  const title = `${formatUmbPlayerName(p1)} vs ${formatUmbPlayerName(p2)}${scorePart} — UMB Match`;
  const description = `Live scoreboard, official SOOP watch link, and inning-by-inning 3-cushion scorecard${record.gameTitle ? ` from ${record.gameTitle}` : ""}.`;

  return {
    title,
    description,
    alternates: { canonical: `/umb/matches/${num}` },
    openGraph: { title, description, type: "website" },
  };
}

export default async function UmbMatchDetailPage({ params, searchParams }: PageProps) {
  const [{ matchNo }, search] = await Promise.all([params, searchParams]);
  if (!MATCH_NO_RE.test(matchNo)) notFound();

  const num = Number(matchNo);
  const hintGameNo = search.game && GAME_NO_RE.test(search.game) ? Number(search.game) : null;
  const { reachable, detail } = await loadMatchDetail(num, hintGameNo);
  if (!detail) return <MatchUnavailable num={num} hintGameNo={hintGameNo} reachable={reachable} />;

  const {
    gameNo, displayGameTitle, stageBadge, matchMeta, liveTable, venueTimeZone, p1, p2,
    pbaCode1, pbaCode2, liveStream, effectiveLiveId, effectiveBroadNo, isLive, isUpcoming,
    tournamentLive, name1, name2, allInnings,
  } = detail;

  return (
    <>
      <div className="border-b border-border bg-card">
        <div className="wrap py-3">
          <UmbSubnav active="none" />
        </div>
      </div>

      <div className="wrap pb-12 pt-5">
        <MatchNavigation detail={detail} />

        {isLive || (isUpcoming && tournamentLive) ? (
          <UmbLiveMatchCentre
            key={num}
            matchNo={num}
            gameNo={gameNo}
            gameTitle={displayGameTitle}
            stageLabel={stageBadge ? stageBadge.label : "UMB 3-Cushion"}
            groupName={matchMeta?.groupName ?? ""}
            tableNo={liveTable?.tableNo ?? matchMeta?.tableNo ?? 0}
            kickoffIso={matchMeta?.kickoffIso ?? liveTable?.kickoffIso ?? null}
            datetime={matchMeta?.datetime ?? ""}
            venueTimeZone={venueTimeZone}
            initialPlayers={[p1, p2]}
            pbaCodes={[pbaCode1, pbaCode2]}
            initialTable={liveTable}
            initialStream={liveStream}
            fallbackLiveId={effectiveLiveId}
            fallbackBroadNo={effectiveBroadNo}
            isInitiallyLive={isLive}
          />
        ) : (
          <div className="grid grid-cols-1 gap-5 lg:grid-cols-[minmax(0,1fr)_328px]">
            <div className="min-w-0 space-y-5">
              <OfficialScoreboard detail={detail} />
              <SetScorecard detail={detail} />
            </div>
            <aside className="min-w-0 space-y-4 lg:sticky lg:top-20 lg:self-start">
              <MatchComparison
                name1={name1}
                name2={name2}
                compareRows={officialComparison(p1, p2, allInnings)}
              />
              <CrossTourLinks
                pbaCode1={pbaCode1} pbaCode2={pbaCode2} name1={name1} name2={name2}
                nation1={p1.nationality} nation2={p2.nationality}
              />
              <Card className="p-4 text-xs text-muted-foreground">
                <p className="font-medium text-foreground">Scorecard Source</p>
                <p className="mt-1 leading-relaxed">
                  Official per-inning carom data from SOOP Billiards &amp; UMB tournament records.
                </p>
                <a
                  href="https://billiards.sooplive.com/"
                  target="_blank"
                  rel="noreferrer noopener"
                  className="mt-2.5 inline-flex items-center gap-1 font-medium text-[var(--pba)] hover:underline"
                >
                  <span>SOOP Billiards</span>
                  <ExternalLink className="size-3" aria-hidden="true" />
                </a>
              </Card>
            </aside>
          </div>
        )}
      </div>
    </>
  );
}

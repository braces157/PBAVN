"use client";

import { alignPlayers } from "./umb-match-identity";
import { useUmbLiveMatch } from "./use-umb-live-match";
import { inferUmbStageTarget, overlayPlayer, type LiveMatchProps } from "./umb-live-match-model";
import { ExternalLink } from "lucide-react";
import { Card } from "@/components/ui/card";
import { formatUmbPlayerName, isLiveTableActive } from "./umb-format";
import { LiveScoreboard } from "./umb-live-scoreboard";
import { MatchComparison } from "./umb-match-comparison";
import { CrossTourLinks } from "./umb-cross-tour-links";
import { playerComparison, compareStat } from "./umb-match-presentation";

export function UmbLiveMatchCentre(match: LiveMatchProps) {
  const { initialPlayers, pbaCodes, stageLabel, isInitiallyLive } = match;
  const stageTarget = inferUmbStageTarget(stageLabel);
  const live = useUmbLiveMatch({ ...match, stageTarget });
  const { table, finalizing } = live;
  const [seedP1, seedP2] = initialPlayers;
  const [pbaCode1, pbaCode2] = pbaCodes;
  const name1 = formatUmbPlayerName(seedP1);
  const name2 = formatUmbPlayerName(seedP2);

  const alignedSides = alignPlayers(initialPlayers, table?.players ?? []);
  const liveP1 = overlayPlayer(seedP1, alignedSides[0], table?.innings ?? 0);
  const liveP2 = overlayPlayer(seedP2, alignedSides[1], table?.innings ?? 0);

  const isActive = table ? isLiveTableActive(table) : isInitiallyLive;
  const currentInning = Math.max(table?.innings ?? 0, liveP1.innings, liveP2.innings);
  const compareRows = playerComparison(liveP1, liveP2, currentInning);
  if (alignedSides.length) {
    const first = alignedSides[0]?.timeoutsUsed ?? 0;
    const second = alignedSides[1]?.timeoutsUsed ?? 0;
    compareRows.push(compareStat("Timeouts Used", first, second, first + " / 2", second + " / 2", false));
  }

  return (
    <div className="grid grid-cols-1 gap-5 lg:grid-cols-[minmax(0,1fr)_328px]">
      <div className="min-w-0 space-y-5">
        {finalizing && (
          <div className="rounded-lg border border-emerald-500/40 bg-emerald-500/10 px-4 py-2.5 text-xs font-medium text-emerald-700 dark:text-emerald-300">
            Match finalized on SOOP — loading the complete official per-inning scorecard…
          </div>
        )}

        <LiveScoreboard
          match={match}
          live={live}
          alignedSides={alignedSides}
          liveP1={liveP1}
          liveP2={liveP2}
          isActive={isActive}
          currentInning={currentInning}
          stageTarget={stageTarget}
        />

        <Card className="px-4 py-3.5 text-xs text-muted-foreground">
          {isActive
            ? "Per-inning turn sheet and progression chart are published by SOOP once the referee confirms the final point — this page will load the full scorecard automatically."
            : "Live Cuesco scoring and official SOOP stream start at scheduled kickoff; the full per-inning scorecard loads automatically after completion."}
        </Card>
      </div>

      {/* Right Rail: Live Auto-Updating Match Comparison + PBA Profiles + Source */}
      <aside className="min-w-0 space-y-4 lg:sticky lg:top-20 lg:self-start">
        <MatchComparison name1={name1} name2={name2} compareRows={compareRows} isActive={isActive} />
        <CrossTourLinks
          pbaCode1={pbaCode1} pbaCode2={pbaCode2} name1={name1} name2={name2}
          nation1={liveP1.nationality} nation2={liveP2.nationality}
        />

        <Card className="p-4 text-xs text-muted-foreground">
          <p className="font-medium text-foreground">Live Telemetry Source</p>
          <p className="mt-1 leading-relaxed">
            Real-time scoring from Cuesco table feeds &amp; official SOOP Billiards live broadcasts. Full per-inning record syncs automatically upon completion.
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
  );
}

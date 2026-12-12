import type { Metadata } from "next";
import Link from "next/link";
import { ChevronDown, ExternalLink } from "lucide-react";
import { PageHeader } from "@/components/domain/filter-bar";
import { Chip, KeyValue, SectionHeading, Stat } from "@/components/ui/primitives";

export const metadata: Metadata = {
  title: "About",
  description:
    "What PBA Hub is, which PBA and UMB 3-cushion circuits it covers, and where every score and statistic comes from.",
  alternates: { canonical: "/about" },
  openGraph: {
    title: "About PBA Hub — 3-Cushion Rules, Circuits & Data Sources",
    description:
      "What PBA Hub is, how PBA/LPBA/Team League and UMB 3-cushion scoring compare, and where every score and statistic comes from.",
    type: "website",
    url: "/about",
  },
};

const CIRCUITS = [
  { name: "PBA Tour", code: "PBA1", blurb: "The top men's professional 3-cushion circuit and flagship tour championships." },
  { name: "LPBA Tour", code: "LPBA1", blurb: "The women's professional 3-cushion circuit, running an overlapping calendar of championships and world titles." },
  { name: "Dream Tour", code: "PBA2", blurb: "The development tier, where players earn ranking points towards promotion." },
  { name: "Challenge Tour", code: "PBA3", blurb: "The entry tier for newly qualified professionals." },
  { name: "Team League", code: "TLG", blurb: "Franchise competition contesting singles, doubles and mixed-doubles 3-cushion sets across regular rounds plus postseason." },
  {
    name: "UMB 3-Cushion",
    code: "UMB",
    blurb: "Union Mondiale de Billard international circuit covering 3-Cushion World Cups, World Championships, and National Teams events.",
  },
];

const UMB_VS_PBA_RULES = [
  {
    rule: "Carom scoring",
    umb: "1 pt for every valid 3-cushion carom (no 2-point bank shots).",
    pba: "1 pt standard carom; 2 pts for bank shots (cushion before first object ball), with no miss penalty.",
  },
  {
    rule: "Match format",
    umb: "Single 30/40-pt races in qualifiers & groups; 50-pt race in World Cup & World Championship knockouts.",
    pba: "Multi-set play (Best of 4/5/7 to 15 or 11 pts; LPBA 11/9 pts after 25-pt opening rounds).",
  },
  {
    rule: "Equalizing inning",
    umb: "Equalizing inning applies in group & qualifier races (draws allowed; knockouts played to 50 pts).",
    pba: "No equalizing inning — a set ends the instant either player reaches the target score.",
  },
  {
    rule: "Tiebreaker",
    umb: "Penalty shootout from the break formation when knockout matches finish tied (ext_score).",
    pba: "Sudden-death Shootout (SO) from break formation on 2–2 ties in PBA R128/R64.",
  },
  {
    rule: "Shot clock",
    umb: "40 seconds per shot with 2 timeouts per match.",
    pba: "35 seconds per shot with limited timeouts per set.",
  },
];

const ENDPOINTS = [
  { path: "/{lang}/ajax/info", what: "Homepage aggregate — news, rankings, galleries, videos" },
  { path: "/{lang}/ajax/leagueInfoList", what: "Circuit codes" },
  { path: "/{lang}/tournament/schedule/ajax/season", what: "Season list" },
  { path: "/{lang}/tournament/schedule/ajax/list", what: "Tournament calendar" },
  { path: "/{lang}/tournament/schedule/ajax/detail", what: "Single event detail" },
  { path: "/{lang}/player/search/ajax/indexList", what: "Player directory with season totals" },
  { path: "/{lang}/player/search/ajax/detail", what: "Player profile" },
  { path: "/{lang}/stats/ranking_prize/ajax/list", what: "Prize-money table" },
  { path: "/{lang}/stats/ranking_point/ajax/list", what: "Ranking-point table" },
  { path: "/{lang}/stats/service/season", what: "Per-player season statistics" },
  { path: "/{lang}/stats/service/tour", what: "Per-player, per-event statistics" },
  { path: "/{lang}/stats/service/champion", what: "Player titles" },
  { path: "/{lang}/stats/service/top5/season", what: "Season category leaders" },
  { path: "/{lang}/stats/service/headtohead", what: "Two-player head-to-head aggregate" },
  { path: "/{lang}/teamLeague/ajax/season", what: "Team league seasons" },
  { path: "/{lang}/teamLeague/ajax/gameList", what: "Team league rounds" },
  { path: "/{lang}/teamLeague/stats/ajax/seasonTeam", what: "Team standings" },
  { path: "/{lang}/teamLeague/stats/ajax/seasonPlayer", what: "Team league player statistics" },
  { path: "/{lang}/teamLeague/stats/ajax/getTeamWinLoseByTeam", what: "Team-vs-team record matrix" },
  { path: "/{lang}/media/press/ajax/list", what: "Press releases" },
  { path: "/{lang}/media/video/ajax/list", what: "Video feed" },
  { path: "app.pbatour.org/mob/contest_new/code_behind/live_info.asp", what: "Live scoreboard fragment" },
  { path: "app.pbatour.org/mob/contest_new/code_behind/contest_result_sur.asp", what: "Event brackets and per-player match search" },
  { path: "team.pbatour.org/mob/code_behind/getPlanDetailEnd_new2.asp", what: "Team-league round fixtures" },
  { path: "team.pbatour.org/mob/code_behind/getPlanResult_new.asp", what: "One fixture's score board and bouts" },
  { path: "team.pbatour.org/mob/ko/planResultDetail.asp", what: "One bout's record-sheet codes" },
  { path: "team.pbatour.org/mob/code_behind/getPlanResultDetail.asp", what: "One bout's per-inning chain as JSON" },
];

const UMB_ENDPOINTS = [
  { path: "billiards.sooplive.com/api/games", what: "UMB tournament catalog (filtered by csc_no != null)" },
  { path: "billiards.sooplive.com/api/game/{gameNo}/matches", what: "Full UMB tournament stages, match box scores & VOD IDs" },
  { path: "billiards.sooplive.com/api/match/{matchNo}/record", what: "Per-inning carom breakdown (set_list) from Sept 2024 onward" },
  { path: "billiards.sooplive.com/api/match/today", what: "Today's scheduled and live UMB matches" },
  { path: "billiards.sooplive.com/api/match/live", what: "Active official SOOP billiards live broadcast streams" },
  { path: "umb.cuesco.net/competition/liveScore?idx={cscNo}", what: "Live Cuesco table ID discovery for active UMB events (plain HTTP)" },
  { path: "umbeu.cueuny.com/tournament/live/webtables/{cscNo}", what: "All-tables live UMB scoreboard grid (plain HTTP)" },
  { path: "score.cuesco.net/board/getRedisLastData", what: "Real-time Cuesco Redis live table snapshot — current run, turn & timeouts" },
  { path: "www.umb-carom.org/ranking", what: "Official UMB WorldPlayers ranking table and PDF archive link" },
];

export default function AboutPage() {
  const totalEndpoints = ENDPOINTS.length + UMB_ENDPOINTS.length;
  return (
    <>
      <PageHeader
        eyebrow="About"
        title="About PBA Hub"
        description="Independent scores, brackets, and statistics reader for the Professional Billiards Association and UMB 3-cushion circuits."
      />

      <div className="wrap py-6">
        <div className="grid gap-px overflow-hidden rounded-xl border border-border bg-border sm:grid-cols-4">
          <div className="bg-card p-5">
            <Stat label="Circuits covered" value={String(CIRCUITS.length)} />
          </div>
          <div className="bg-card p-5">
            <Stat label="Seasons of history" value="8" />
          </div>
          <div className="bg-card p-5">
            <Stat label="Players indexed" value="1,700+" />
          </div>
          <div className="bg-card p-5">
            <Stat label="Upstream endpoints" value={String(totalEndpoints)} accent />
          </div>
        </div>

        <section className="mt-10">
          <SectionHeading
            eyebrow="Circuits"
            title="Tour Structure"
            description="Five PBA professional competitions alongside the international UMB 3-cushion circuit."
          />
          <div className="mt-4 grid gap-3.5 sm:grid-cols-2 lg:grid-cols-3">
            {CIRCUITS.map((circuit) => (
              <div key={circuit.code} className="rounded-xl border border-border bg-card p-5">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-base font-semibold text-foreground">{circuit.name}</h3>
                  <Chip tone="carom">{circuit.code}</Chip>
                </div>
                <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{circuit.blurb}</p>
              </div>
            ))}
          </div>
        </section>

        <section id="rules" className="mt-10 scroll-mt-20">
          <SectionHeading
            eyebrow="Fan guide"
            title="How PBA 3-Cushion Works"
            description="Key differences between PBA/LPBA/Team League and traditional UMB 3-cushion billiards."
          />

          <div className="mt-4 grid gap-3.5 md:grid-cols-2 lg:grid-cols-3">
            <div className="rounded-xl border border-border bg-card p-5">
              <p className="font-mono text-[11px] font-semibold uppercase tracking-wider text-amber-700 dark:text-amber-400">
                Core scoring
              </p>
              <h3 className="mt-1 text-base font-semibold text-foreground">2-Point Bank Shots &amp; No Equalizer</h3>
              <ul className="mt-2.5 space-y-1.5 text-xs leading-relaxed text-muted-foreground">
                <li><strong className="text-foreground">1 pt:</strong> Standard 3-cushion carom (object ball first).</li>
                <li><strong className="text-foreground">2 pts (Bank Shot):</strong> Cue ball hits a cushion before the first object ball — no penalty on a miss.</li>
                <li><strong className="text-foreground">No equalizing inning:</strong> The set ends the instant a player reaches the target score, making the opening break (<strong className="text-foreground">Lag / Break</strong>) a real edge.</li>
                <li><strong className="text-foreground">Shot clock:</strong> 35 seconds per shot with limited timeouts per set.</li>
              </ul>
            </div>

            <div className="rounded-xl border border-border bg-card p-5">
              <p className="font-mono text-[11px] font-semibold uppercase tracking-wider text-[var(--pba)]">
                PBA &amp; LPBA Tours
              </p>
              <h3 className="mt-1 text-base font-semibold text-foreground">Round Formats &amp; Shootouts</h3>
              <ul className="mt-2.5 space-y-1.5 text-xs leading-relaxed text-muted-foreground">
                <li><strong className="text-foreground">PBA R128 &amp; R64:</strong> Best of 4 sets (15 pts). Tied <strong className="text-foreground">2–2</strong> goes to a sudden-death <strong className="text-foreground">Shootout (SO)</strong> from the break formation.</li>
                <li><strong className="text-foreground">PBA R32–QF / SF–Final:</strong> Best of 5 (15/11 pts) and Best of 7 (15/11 pts).</li>
                <li><strong className="text-foreground">LPBA PPQ / PQ / R64:</strong> Single-game <strong className="text-foreground">25-point / 50-minute</strong> format (ties broken by HR1 → HR2 → Banking lag).</li>
                <li><strong className="text-foreground">LPBA R32+:</strong> Set format to 11 pts (deciding set 9 pts); Final is Best of 7.</li>
              </ul>
            </div>

            <div className="rounded-xl border border-border bg-card p-5">
              <p className="font-mono text-[11px] font-semibold uppercase tracking-wider text-emerald-700 dark:text-emerald-400">
                PBA Team League
              </p>
              <h3 className="mt-1 text-base font-semibold text-foreground">7-Set Order &amp; 3–2–1 Points</h3>
              <ul className="mt-2.5 space-y-1.5 text-xs leading-relaxed text-muted-foreground">
                <li><strong className="text-foreground">Fixed 7-set order (first to 4):</strong> S1 Men&apos;s Doubles (11) · S2 Women&apos;s Doubles (9) · S3 Men&apos;s Singles (15) · S4 Mixed Doubles (9) · S5 Men&apos;s Singles (11) · S6 Women&apos;s Singles (9) · S7 Men&apos;s Singles (11).</li>
                <li><strong className="text-foreground">Match points:</strong> 4–0 / 4–1 / 4–2 = <strong className="text-foreground">3 pts</strong> (loser 0). 4–3 = <strong className="text-foreground">2 pts</strong> (loser <strong className="text-foreground">1 pt</strong>).</li>
                <li><strong className="text-foreground">Postseason:</strong> Each round winner clinches a playoff berth; duplicate winners open Wild Card spots by Overall standings.</li>
              </ul>
            </div>

            <div className="rounded-xl border border-border bg-card p-5">
              <p className="font-mono text-[11px] font-semibold uppercase tracking-wider text-rose-700 dark:text-rose-400">
                Season stakes
              </p>
              <h3 className="mt-1 text-base font-semibold text-foreground">World Championship &amp; Q-School</h3>
              <ul className="mt-2.5 space-y-1.5 text-xs leading-relaxed text-muted-foreground">
                <li><strong className="text-foreground">World Championship (Top 32 Prize Money):</strong> Season finale major with 8 groups of 4 → R16 knockout (₩200M PBA champion prize).</li>
                <li><strong className="text-foreground">Division 1 Survival (Top ~60 Points):</strong> Top ~60 retain their PBA1 tour card; lower finishers are relegated to <strong className="text-foreground">Q-School</strong>.</li>
                <li><strong className="text-foreground">Dream Tour Promotion:</strong> Top 20 in Dream Tour earn direct promotion to PBA1.</li>
              </ul>
            </div>

            <div className="rounded-xl border border-border bg-card p-5">
              <p className="font-mono text-[11px] font-semibold uppercase tracking-wider text-amber-700 dark:text-amber-400">
                Special awards
              </p>
              <h3 className="mt-1 text-base font-semibold text-foreground">Perfect Q &amp; Welcome Top Ranking</h3>
              <ul className="mt-2.5 space-y-1.5 text-xs leading-relaxed text-muted-foreground">
                <li><strong className="text-foreground">Perfect Q (퍼펙트큐):</strong> Clearing an entire set in 1 single inning (15 pts in 1 inn for PBA / 11 pts for LPBA — pays ₩10M in regular tours, ₩20M at World Championship).</li>
                <li><strong className="text-foreground">Welcome Top Ranking:</strong> Awarded to the highest single-match average in each tournament (₩4M).</li>
              </ul>
            </div>

            <div className="rounded-xl border border-border bg-card p-5">
              <p className="font-mono text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                Glossary
              </p>
              <h3 className="mt-1 text-base font-semibold text-foreground">Reading the Abbreviations</h3>
              <dl className="mt-2.5 space-y-1 text-xs text-muted-foreground">
                <div>
                  <dt className="inline font-mono font-semibold text-foreground">AVG</dt>
                  <dd className="inline"><span aria-hidden="true"> — </span>Points scored per inning.</dd>
                </div>
                <div>
                  <dt className="inline font-mono font-semibold text-foreground">HR</dt>
                  <dd className="inline"><span aria-hidden="true"> — </span>High run (longest consecutive point streak).</dd>
                </div>
                <div>
                  <dt className="inline font-mono font-semibold text-foreground">1P / 2P / BS%</dt>
                  <dd className="inline"><span aria-hidden="true"> — </span>1-pt shots, 2-pt bank shots, and share of points from bank shots.</dd>
                </div>
                <div>
                  <dt className="inline font-mono font-semibold text-foreground">GP9 / GP11 / GP15</dt>
                  <dd className="inline"><span aria-hidden="true"> — </span>Set race target (9, 11, or 15 points).</dd>
                </div>
                <div>
                  <dt className="inline font-mono font-semibold text-foreground">SO / KST</dt>
                  <dd className="inline"><span aria-hidden="true"> — </span>Sudden-death Shootout / Korea Standard Time (UTC+9).</dd>
                </div>
              </dl>
            </div>
          </div>

          <div className="mt-4 overflow-hidden rounded-xl border border-border bg-card">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border bg-secondary/35 px-5 py-3.5">
              <div>
                <p className="font-mono text-[11px] font-semibold uppercase tracking-wider text-[var(--pba)]">
                  Cross-tour rules
                </p>
                <h3 className="mt-0.5 text-base font-semibold text-foreground">
                  UMB vs PBA — Rules Comparison
                </h3>
              </div>
              <Link
                href="/umb"
                className="inline-flex min-h-9 items-center rounded-md border border-border bg-background px-3 text-xs font-medium text-foreground transition-colors hover:bg-accent hover:no-underline"
              >
                Explore UMB Hub →
              </Link>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-border bg-secondary/20 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                    <th className="w-[160px] px-5 py-2.5">Rule</th>
                    <th className="px-5 py-2.5">UMB (World Cup / World Championship)</th>
                    <th className="px-5 py-2.5">PBA / LPBA</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border/70">
                  {UMB_VS_PBA_RULES.map((row) => (
                    <tr key={row.rule} className="align-top">
                      <td className="px-5 py-3 font-semibold text-foreground">{row.rule}</td>
                      <td className="px-5 py-3 leading-relaxed text-muted-foreground">{row.umb}</td>
                      <td className="px-5 py-3 leading-relaxed text-muted-foreground">{row.pba}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </section>

        <section id="data" className="mt-10 scroll-mt-20">
          <SectionHeading
            eyebrow="Data provenance"
            title="Where the numbers come from"
            description="All figures are fetched server-side from public PBA, SOOP Billiards, Cuesco, and UMB data feeds."
          />

          <div className="mt-4 grid gap-5 lg:grid-cols-[0.9fr_1.1fr] lg:gap-8">
            <div className="rounded-xl border border-border bg-card p-5">
              <p className="font-mono text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
                Architecture
              </p>
              <dl className="mt-2.5">
                <KeyValue label="Sources">pbatour.org · SOOP · Cuesco · UMB</KeyValue>
                <KeyValue label="Transport">Server-side JSON &amp; HTML</KeyValue>
                <KeyValue label="Cache">15s – 24h per endpoint</KeyValue>
                <KeyValue label="Normalisation">Season, circuit, cross-tour &amp; naming unified</KeyValue>
                <KeyValue label="Language">English labels, original Korean retained</KeyValue>
              </dl>
              <p className="mt-3 text-xs leading-relaxed text-muted-foreground">
                Upstream services do not emit CORS headers, so all requests run server-side and degrade gracefully if a terminal times out.
              </p>
            </div>

            <div className="space-y-3">
              <details className="group overflow-hidden rounded-xl border border-border bg-card">
                <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between bg-secondary/40 px-4 py-3 text-xs font-semibold text-foreground group-open:border-b group-open:border-border [&::-webkit-details-marker]:hidden">
                  <span>PBA upstream endpoints ({ENDPOINTS.length})</span>
                  <span className="inline-flex items-center gap-1.5 font-normal text-muted-foreground">
                    <span className="group-open:hidden">Expand</span>
                    <span className="hidden group-open:inline">Collapse</span>
                    <ChevronDown className="size-3.5 transition-transform group-open:rotate-180" aria-hidden="true" />
                  </span>
                </summary>
                <div className="max-h-[360px] overflow-y-auto">
                  <table className="stat-table">
                    <tbody>
                      {ENDPOINTS.map((endpoint) => (
                        <tr key={endpoint.path}>
                          <td className="!text-left">
                            <code
                              title={endpoint.path}
                              className="block max-w-full truncate font-mono text-xs font-medium text-foreground sm:max-w-[460px]"
                            >
                              {endpoint.path}
                            </code>
                            <span className="mt-0.5 block text-xs text-muted-foreground">{endpoint.what}</span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </details>

              <details className="group overflow-hidden rounded-xl border border-border bg-card">
                <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between bg-secondary/40 px-4 py-3 text-xs font-semibold text-foreground group-open:border-b group-open:border-border [&::-webkit-details-marker]:hidden">
                  <span>UMB / SOOP / Cuesco endpoints ({UMB_ENDPOINTS.length})</span>
                  <span className="inline-flex items-center gap-1.5 font-normal text-muted-foreground">
                    <span className="group-open:hidden">Expand</span>
                    <span className="hidden group-open:inline">Collapse</span>
                    <ChevronDown className="size-3.5 transition-transform group-open:rotate-180" aria-hidden="true" />
                  </span>
                </summary>
                <div className="max-h-[360px] overflow-y-auto">
                  <table className="stat-table">
                    <tbody>
                      {UMB_ENDPOINTS.map((endpoint) => (
                        <tr key={endpoint.path}>
                          <td className="!text-left">
                            <code
                              title={endpoint.path}
                              className="block max-w-full truncate font-mono text-xs font-medium text-foreground sm:max-w-[460px]"
                            >
                              {endpoint.path}
                            </code>
                            <span className="mt-0.5 block text-xs text-muted-foreground">{endpoint.what}</span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </details>
            </div>
          </div>
        </section>

        <section className="mt-10">
          <SectionHeading eyebrow="Legal" title="Attribution" />
          <div className="mt-3 max-w-3xl space-y-2.5 text-sm leading-relaxed text-muted-foreground">
            <p>
              PBA Hub is an unofficial, independent 3-cushion scores and statistics platform. The Professional
              Billiards Association, PBA, LPBA, Dream Tour, Challenge Tour, PBA Team League, Union Mondiale de
              Billard (UMB), SOOP Billiards, and Cuesco marks belong to their respective owners.
            </p>
            <p>
              Statistics are reproduced directly from public association and scoring feeds for informational
              purposes.
            </p>
          </div>
        </section>

        <section className="mt-10">
          <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-border bg-card p-5">
            <div>
              <h2 className="text-base font-semibold text-foreground">Official association portals</h2>
              <p className="mt-0.5 text-sm text-muted-foreground">
                Visit pbatour.org and umb-carom.org for official entry forms, rule books and broadcast announcements.
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <a
                href="https://www.pbatour.org/en/index"
                target="_blank"
                rel="noreferrer noopener"
                className="inline-flex min-h-10 items-center gap-1.5 rounded-md bg-primary px-4 text-xs font-medium text-primary-foreground transition-colors hover:bg-primary/90 hover:no-underline sm:min-h-9"
              >
                pbatour.org
                <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                <span className="sr-only"> (opens in new tab)</span>
              </a>
              <a
                href="https://www.umb-carom.org"
                target="_blank"
                rel="noreferrer noopener"
                className="inline-flex min-h-10 items-center gap-1.5 rounded-md border border-border bg-background px-4 text-xs font-medium text-foreground transition-colors hover:bg-accent hover:no-underline sm:min-h-9"
              >
                umb-carom.org
                <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                <span className="sr-only"> (opens in new tab)</span>
              </a>
              <Link
                href="/umb"
                className="inline-flex min-h-10 items-center rounded-md border border-border bg-background px-4 text-xs font-medium text-foreground transition-colors hover:bg-accent hover:no-underline sm:min-h-9"
              >
                UMB Hub
              </Link>
              <Link
                href="/schedule"
                className="inline-flex min-h-10 items-center rounded-md border border-border bg-background px-4 text-xs font-medium text-foreground transition-colors hover:bg-accent hover:no-underline sm:min-h-9"
              >
                Schedule
              </Link>
            </div>
          </div>
        </section>
      </div>
    </>
  );
}

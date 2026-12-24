import { translateKoreanTourTitle } from "@/lib/pba/service";
import { normalizePlayerStat } from "@/lib/normalize";
import { average, grouped, percent, wonCompact } from "@/lib/format";
import { Panel, cn } from "@/components/ui/primitives";
import { TourTrendChart } from "@/components/domain/tour-trend-chart";
import type { ProfileModel } from "./profile-model";

export function TourResults({ model }: { model: ProfileModel }) {
  const { tourStats, hasData, line, seasonTitle, trendPoints } = model;
  if (!tourStats.length) return null;
  return (
    <Panel
      id="events"
      className="scroll-mt-24"
      title="Tour-by-tour results"
      meta={`${tourStats.length} ${tourStats.length === 1 ? "event" : "events"} · ${seasonTitle}`}
    >
      <TourTrendChart points={trendPoints} seasonAverage={line.average} />
      <div className="overflow-x-auto">
        <table className="stat-table">
          <thead>
            <tr>
              <th className="!text-left">Tour</th>
              <th>Avg</th>
              <th className="hidden sm:table-cell">HR</th>
              <th className="hidden sm:table-cell">Matches</th>
              <th className="hidden md:table-cell">Bank</th>
              <th className="hidden md:table-cell">Attack</th>
              <th>Prize</th>
            </tr>
          </thead>
          <tbody>
            {tourStats.map((tour) => {
              const stat = normalizePlayerStat(tour);
              const aboveSeason = hasData && stat.average >= line.average;
              return (
                <tr key={`${tour.TourCode}-${tour.TourTitleEn}`}>
                  <td className="!text-left">
                    <span className="block min-w-[180px] text-[12.5px] font-medium leading-snug text-foreground">
                      {translateKoreanTourTitle(tour.TourTitleEn || tour.TourTitle)}
                    </span>
                  </td>
                  <td
                    className={cn(
                      "font-bold",
                      aboveSeason ? "text-emerald-700 dark:text-emerald-400" : "text-foreground",
                    )}
                  >
                    {average(stat.average)}
                  </td>
                  <td className="hidden sm:table-cell">{grouped(stat.highRun)}</td>
                  <td className="hidden text-muted-foreground sm:table-cell">{grouped(stat.matches)}</td>
                  <td className="hidden text-muted-foreground md:table-cell">{percent(stat.bankShotRate)}</td>
                  <td className="hidden text-muted-foreground md:table-cell">{percent(stat.attackRate)}</td>
                  <td className="font-semibold">{wonCompact(tour.상금)}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      {hasData && (
        <p className="border-t border-border px-2.5 py-2 text-[12px] text-muted-foreground">
          <span className="font-semibold text-emerald-700 dark:text-emerald-400">Green</span> averages beat the season average of{" "}
          {average(line.average)}.
        </p>
      )}
    </Panel>
  );
}

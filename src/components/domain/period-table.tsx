import Link from "@/components/ui/link";
import { RankBadge } from "@/components/ui/primitives";
import { formatPeriodValue, type PeriodCategory, type PeriodStat } from "@/lib/period";

const RATE_CATEGORY_KEYS = new Set([
  "average",
  "longRunRate",
  "bankShotRate",
  "firstShotRate",
  "attackRate",
  "closingRate",
  "expectedPoints",
]);

export function PeriodTable({
  rows,
  category,
}: {
  rows: PeriodStat[];
  category: PeriodCategory;
}) {
  if (rows.length === 0) {
    return (
      <p className="px-4 py-10 text-center text-[12.5px] text-muted-foreground">
        The association has published no {category.label.toLowerCase()} figures for this window.
      </p>
    );
  }

  const isWinsCategory = category.key === "wins";
  const isRateCategory = RATE_CATEGORY_KEYS.has(category.key);
  const showAvg = category.key !== "average";
  const showOnePoints = category.key !== "onePoints";
  const showLongRun = category.key !== "longRunRate";
  const showBankShot = category.key !== "bankShotRate";
  const showFirstShot = category.key !== "firstShotRate";
  const showExpected = category.key !== "expectedPoints";
  const showHighRun = category.key !== "highRun";

  return (
    <div>
      <div className="overflow-x-auto">
        <table className="stat-table w-full">
          <caption className="sr-only">
            Players ranked by {category.label}. {category.hint}
          </caption>
          <thead>
            <tr>
              <th scope="col" className="!w-10 !text-left">
                #
              </th>
              <th scope="col" className="!text-left">
                Player
              </th>
              <th scope="col" className="bg-secondary/60 !text-foreground">
                {isWinsCategory ? (
                  <abbr title="Wins and losses" className="no-underline">W–L</abbr>
                ) : (
                  category.column
                )}
              </th>
            {showAvg && (
              <th scope="col" className="hidden sm:table-cell">
                <abbr title="Points per inning" className="no-underline">Avg</abbr>
              </th>
            )}
            <th scope="col" className="hidden sm:table-cell">
              <abbr title="Innings played" className="no-underline">Inn</abbr>
            </th>
            {showOnePoints && (
              <th scope="col" className="hidden md:table-cell">
                <abbr title="1-point shots" className="no-underline">1P</abbr>
              </th>
            )}
            {showLongRun && (
              <th scope="col" className="hidden md:table-cell">
                <abbr title="Long-run rate" className="no-underline">LR%</abbr>
              </th>
            )}
            {showBankShot && (
              <th scope="col" className="hidden lg:table-cell">
                <abbr title="Bank-shot rate" className="no-underline">BS%</abbr>
              </th>
            )}
            {showFirstShot && (
              <th scope="col" className="hidden lg:table-cell">
                <abbr title="First-shot success rate" className="no-underline">1st%</abbr>
              </th>
            )}
            {showExpected && (
              <th scope="col" className="hidden xl:table-cell">
                <abbr title="Expected points per inning" className="no-underline">xPts</abbr>
              </th>
            )}
            {showHighRun && (
              <th scope="col" className="hidden xl:table-cell">
                <abbr title="High run" className="no-underline">HR</abbr>
              </th>
            )}
            {!isWinsCategory && (
              <th scope="col">
                <abbr title="Wins and losses" className="no-underline">W–L</abbr>
              </th>
            )}
          </tr>
        </thead>
        <tbody>
          {rows.map((row, index) => (
            <tr key={row.memCode}>
              <td className="!text-left">
                <RankBadge rank={index + 1} size="sm" />
              </td>
              <td className="!text-left">
                <Link
                  prefetch={false}
                  href={`/players/${row.memCode}`}
                  className="-my-2 inline-flex min-h-10 max-w-[130px] items-center text-[14px] font-medium text-foreground transition-colors hover:text-[var(--pba)] hover:underline sm:my-0 sm:min-h-0 sm:max-w-[190px]"
                >
                  <span className="truncate">{row.name}</span>
                </Link>
              </td>
              <td className="tnum whitespace-nowrap bg-secondary/25 font-bold text-foreground">
                {isWinsCategory
                  ? `${row.wins}–${row.losses}`
                  : formatPeriodValue(category.unit, category.value(row))}
              </td>
              {showAvg && (
                <td className="tnum hidden text-muted-foreground sm:table-cell">
                  {formatPeriodValue("avg", row.average)}
                </td>
              )}
              <td className="tnum hidden text-muted-foreground sm:table-cell">
                {row.innings.toLocaleString("en-US")}
              </td>
              {showOnePoints && (
                <td className="tnum hidden text-muted-foreground md:table-cell">
                  {row.onePoints.toLocaleString("en-US")}
                </td>
              )}
              {showLongRun && (
                <td className="tnum hidden text-muted-foreground md:table-cell">
                  {formatPeriodValue("pct", row.longRunRate)}
                </td>
              )}
              {showBankShot && (
                <td className="tnum hidden text-muted-foreground lg:table-cell">
                  {formatPeriodValue("pct", row.bankShotRate)}
                </td>
              )}
              {showFirstShot && (
                <td className="tnum hidden text-muted-foreground lg:table-cell">
                  {formatPeriodValue("pct", row.firstShotRate)}
                </td>
              )}
              {showExpected && (
                <td className="tnum hidden text-muted-foreground xl:table-cell">
                  {formatPeriodValue("num", row.expectedPoints)}
                </td>
              )}
              {showHighRun && (
                <td className="tnum hidden text-muted-foreground xl:table-cell">{row.highRun}</td>
              )}
              {!isWinsCategory && (
                <td className="tnum whitespace-nowrap text-foreground">
                  {row.wins}–{row.losses}
                </td>
              )}
            </tr>
          ))}
        </tbody>
        </table>
      </div>
      <p className="border-t border-border bg-secondary/40 px-4 py-2 font-mono text-[12px] text-muted-foreground">
        Top 25 · Period-window table · {isRateCategory ? "min. 3 matches" : "all qualified players"} · figures reflect the active date window and may differ from full-season category cards
      </p>
    </div>
  );
}

import Link from "@/components/ui/link";
import { dateParts, groupDaysByWeekAndMonth } from "@/lib/format";
import { RailFocus } from "./rail-focus";

export function DateRail({
  days, counts, selected, today, hrefFor,
}: {
  days: string[];
  counts: Map<string, number>;
  selected: string;
  today: string;
  hrefFor: (day: string) => string;
}) {
  const weeks = groupDaysByWeekAndMonth(days);
  if (!days.length) return null;
  return (
    <nav aria-label="Dates" className="min-w-0 lg:sticky lg:top-20 lg:self-start lg:overflow-hidden lg:rounded-xl lg:border lg:border-border lg:bg-card">
      <p className="hidden border-b border-border px-3 py-2 text-[12px] font-medium uppercase tracking-wider text-muted-foreground lg:block">
        Dates
      </p>
      <div className="rail-scroll flex gap-1.5 overflow-x-auto pb-1.5 lg:block lg:max-h-[calc(100vh-200px)] lg:overflow-x-hidden lg:pb-0" data-rail-scroll="schedule-rail">
        <RailFocus id={`day-${selected}`} />
        {weeks.map((week, i) => (
          <div key={week.key} className="contents lg:block lg:border-b lg:border-border/60 lg:last:border-b-0">
            {week.monthKey !== weeks[i - 1]?.monthKey && (
              <p className="hidden px-2.5 pb-0.5 pt-2 text-[12px] font-medium uppercase tracking-wider text-muted-foreground lg:block">
                {week.label}
              </p>
            )}
            {week.days.map(day => {
              const parts = dateParts(day);
              const count = counts.get(day) ?? 0;
              return (
                <Link
                  key={day}
                  id={`day-${day}`}
                  href={hrefFor(day)}
                  prefetch={false}
                  aria-current={day === selected ? "date" : undefined}
                  aria-label={`${day} · ${count} event${count === 1 ? "" : "s"}`}
                  className={day === today ? "rail-day today" : "rail-day"}
                >
                  <span>{parts.weekday}<span className="lg:hidden"> {parts.month}</span></span>
                  <b>{Number(parts.day)}</b>
                  {count > 0 && <i aria-hidden="true">{"•".repeat(Math.min(count, 3))}</i>}
                </Link>
              );
            })}
          </div>
        ))}
      </div>
    </nav>
  );
}

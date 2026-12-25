import Link from "@/components/ui/link";
import type { TableRow, TableColumn } from "./data-table";
import { cn } from "./primitives";
import { Cell } from "./table-cell";

export const HIDE_CLASS: Record<NonNullable<TableColumn["hideBelow"]>, string> = {
  sm: "hidden sm:table-cell",
  md: "hidden md:table-cell",
  lg: "hidden lg:table-cell",
  xl: "hidden xl:table-cell",
};

export function RowWithDivider({
  divider, row, rankNumber, columns, activeSortId, onNavigate,
}: {
  divider?: TableRow["dividerBefore"];
  row: TableRow;
  rankNumber: number;
  columns: TableColumn[];
  activeSortId?: string;
  onNavigate: (href: string) => void;
}) {
  const hasInlineLink = Object.values(row.cells).some(
    (c) => typeof c === "object" && c !== null && "kind" in c && c.kind === "person" && Boolean(c.href),
  );
  const rankCls = cn(
    "inline-grid h-5 min-w-5 place-items-center rounded-md px-1 font-mono text-[12px] font-semibold tabular-nums",
    rankNumber === 1
      ? "bg-foreground text-background"
      : rankNumber <= 3
        ? "bg-secondary text-foreground"
        : "text-muted-foreground group-hover:text-foreground",
  );
  const dividerTone =
    divider?.tone === "rose"
      ? "border-rose-500/40 bg-rose-500/10 text-rose-700 dark:text-rose-300"
      : divider?.tone === "amber"
        ? "border-amber-500/40 bg-amber-500/10 text-amber-800 dark:text-amber-300"
        : "border-emerald-500/40 bg-emerald-500/10 text-emerald-800 dark:text-emerald-300";

  return (
    <>
      {divider && (
        <tr className="pointer-events-none">
          <td
            colSpan={columns.length + 1}
            className={cn(
              "!border-y !py-1.5 !text-left font-mono text-[12px] font-semibold uppercase tracking-wider",
              dividerTone,
            )}
          >
            {divider.label}
          </td>
        </tr>
      )}
      <tr
        className="group"
        data-href={row.href}
        onClick={(event) => {
          if (!row.href || event.shiftKey || event.altKey) return;
          if ((event.target as HTMLElement).closest("a, button, input, select, textarea")) return;
          if (typeof window !== "undefined" && window.getSelection()?.toString()) return;
          if (event.metaKey || event.ctrlKey) {
            window.open(row.href, "_blank", "noopener,noreferrer");
            return;
          }
          onNavigate(row.href);
        }}
      >
        <td>
          {row.href && !hasInlineLink ? (
            <Link prefetch={false} href={row.href} aria-label={row.linkLabel ?? "Open details"} className={cn(rankCls, "hover:no-underline")}>
              {rankNumber}
            </Link>
          ) : (
            <span className={rankCls}>{rankNumber}</span>
          )}
        </td>
        {columns.map((column) => {
          const alignRight =
            column.align === "right" || (column.align === undefined && column.numeric);
          const isSorted = activeSortId === column.id;
          return (
            <td
              key={column.id}
              className={cn(
                column.hideBelow && !isSorted && HIDE_CLASS[column.hideBelow],
                !alignRight && "!text-left",
              )}
            >
              <Cell value={row.cells[column.id]} />
            </td>
          );
        })}
      </tr>
    </>
  );
}

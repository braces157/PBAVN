import Link from "next/link";
import { flagClass } from "@/lib/flag";
import type { CellValue } from "./data-table";
import { cn } from "./primitives";
import { SafeImage } from "./safe-image";

export function Cell({ value }: { value: CellValue }) {
  if (value === null || value === undefined || value === "") {
    return <span className="text-muted-foreground">—</span>;
  }

  if (typeof value === "number") {
    return <span className="font-mono tabular-nums">{value.toLocaleString("en-US")}</span>;
  }
  if (typeof value === "string") return <>{value}</>;

  if (value.kind === "rank") {
    return (
      <span
        className={cn(
          "inline-grid h-5 min-w-5 place-items-center rounded-md px-1 font-mono text-[11px] font-semibold tabular-nums",
          value.value === 1
            ? "bg-foreground text-background"
            : value.value <= 3
              ? "bg-secondary text-foreground"
              : "text-muted-foreground",
        )}
      >
        {value.value || "—"}
      </span>
    );
  }

  if (value.kind === "tag") {
    return (
      <span className="inline-flex items-center rounded-md border border-border bg-secondary/70 px-1.5 py-0.5 font-mono text-[10px] font-medium uppercase tracking-wide text-muted-foreground">
        {value.text}
      </span>
    );
  }

  if (value.kind === "nation") {
    if (!value.code) return <span className="text-muted-foreground">—</span>;
    return (
      <span className="inline-flex items-center gap-1.5 font-mono text-xs text-muted-foreground">
        <i className={flagClass(value.code)} aria-hidden="true" />
        <span>{value.code}</span>
      </span>
    );
  }

  if (value.kind === "link") {
    return (
      <Link
        href={value.href}
        onClick={(e) => e.stopPropagation()}
        className="text-[13px] font-medium text-muted-foreground underline-offset-2 transition-colors hover:text-foreground hover:underline"
      >
        {value.text}
      </Link>
    );
  }

  const fallbackInitials =
    value.name
      .split(/\s+/)
      .slice(0, 2)
      .map((part) => part[0] ?? "")
      .join("")
      .toUpperCase() || "–";

  return (
    <Link prefetch={false} href={value.href} className="group/cell flex items-center gap-2 transition-colors hover:no-underline sm:gap-2.5">
      <span className="relative inline-grid h-6 w-6 shrink-0 place-items-center overflow-hidden rounded-full border border-border bg-secondary text-[10px] font-semibold text-muted-foreground sm:h-7 sm:w-7">
        <span aria-hidden="true">{fallbackInitials}</span>
        <SafeImage
          src={value.photo}
          alt=""
          revealOnLoad
          className="absolute inset-0 h-full w-full object-cover object-top"
          fallback={null}
        />
      </span>
      <span className="block min-w-0 max-w-[130px] sm:max-w-[175px]">
        <span className="block truncate text-[12.5px] font-medium text-foreground group-hover/cell:underline sm:text-[13px]">
          {value.name}
        </span>
        {value.sub && <span className="block truncate text-[10.5px] text-muted-foreground sm:text-[11px]">{value.sub}</span>}
      </span>
      {value.badge && (
        <span className="shrink-0 rounded-md border border-border bg-secondary/70 px-1.5 py-0.5 font-mono text-[10px] font-medium uppercase text-muted-foreground">
          {value.badge}
        </span>
      )}
    </Link>
  );
}

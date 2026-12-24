import { cn } from "@/lib/utils";
import { DataStatus } from "@/components/site/data-status";
import { FilterChips } from "./filter-chips";
import { FilterSelect } from "./filter-select";

/** Long lists read better as a dropdown than as a row of chips. */
const SELECT_KEYS = new Set(["season", "tour", "nation", "club", "team"]);

export interface FilterOption {
  value: string;
  label: string;
  count?: number;
}

export function FilterRow({
  label,
  options,
  active,
  basePath,
  params,
  paramKey,
  className,
}: {
  label: string;
  options: FilterOption[];
  active: string;
  basePath: string;
  params: Record<string, string | undefined>;
  paramKey: string;
  className?: string;
}) {
  const buildHref = (value: string) => {
    const search = new URLSearchParams();
    for (const [key, raw] of Object.entries(params)) {
      if (!raw || key === paramKey) continue;
      search.set(key, raw);
    }
    if (value) search.set(paramKey, value);
    const qs = search.toString();
    return qs ? `${basePath}?${qs}` : basePath;
  };

  const scrollable = options.length >= 4;
  const items = options.map((option) => ({
    value: option.value,
    label: option.label,
    href: buildHref(option.value),
    count: option.count,
  }));

  return (
    <div className={cn("flex w-full min-w-0 flex-col gap-1.5 sm:w-auto sm:flex-row sm:flex-wrap sm:items-center sm:gap-x-3", className)}>
      <span className="shrink-0 text-xs font-medium text-muted-foreground">
        {label}
      </span>
      {SELECT_KEYS.has(paramKey) ? (
        <FilterSelect label={label} items={items} active={active} />
      ) : (
        <FilterChips
          label={label}
          items={items}
          active={active}
          scrollable={scrollable}
          autoPrefetchAdjacent={paramKey === "metric"}
        />
      )}
    </div>
  );
}

export function PageHeader({
  eyebrow,
  title,
  description,
  children,
  failures,
}: {
  eyebrow: string;
  title: string;
  description?: string;
  children?: React.ReactNode;
  failures?: string[];
}) {
  return (
    <header className="border-b border-border bg-card">
      <div className="wrap py-5 sm:py-6">
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs">
          <p className="font-medium text-[var(--pba)]">{eyebrow}</p>
          {description && (
            <>
              <span aria-hidden="true" className="text-muted-foreground/60">
                /
              </span>
              <p className="text-muted-foreground">{description}</p>
            </>
          )}
        </div>
        <h1 className="mt-1.5 text-2xl font-semibold tracking-tight text-foreground sm:text-3xl">
          {title}
        </h1>
        {children && <div className="mt-4">{children}</div>}
        <DataStatus failures={failures} />
      </div>
    </header>
  );
}

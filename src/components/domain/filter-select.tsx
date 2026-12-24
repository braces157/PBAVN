"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState, useTransition } from "react";
import { ChevronDown } from "lucide-react";
import { cn } from "@/lib/utils";
import type { FilterChipItem } from "./filter-chips";

export function FilterSelect({
  label,
  items,
  active,
}: {
  label: string;
  items: FilterChipItem[];
  active: string;
}) {
  const router = useRouter();
  const [value, setValue] = useState(active);
  const [pending, startTransition] = useTransition();

  useEffect(() => setValue(active), [active]);

  return (
    <div className="relative w-full min-w-0 sm:w-auto">
      <select
        aria-label={label}
        aria-busy={pending}
        value={value}
        onChange={(event) => {
          const next = items.find((item) => item.value === event.target.value);
          if (!next) return;
          setValue(next.value);
          startTransition(() => router.push(next.href, { scroll: false }));
        }}
        className={cn(
          "h-10 w-full cursor-pointer appearance-none truncate rounded-lg border border-border bg-secondary pl-3 pr-9 text-sm font-medium text-foreground transition-colors hover:bg-accent sm:w-auto sm:max-w-[280px]",
          pending && "opacity-75",
        )}
      >
        {items.map((item) => (
          <option key={item.value || "all"} value={item.value} className="bg-card text-foreground">
            {item.label}
            {typeof item.count === "number" ? ` (${item.count})` : ""}
          </option>
        ))}
      </select>
      <ChevronDown
        className="pointer-events-none absolute right-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
        aria-hidden="true"
      />
    </div>
  );
}

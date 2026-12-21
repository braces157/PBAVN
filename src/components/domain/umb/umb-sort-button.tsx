import { ArrowDown, ArrowUp, ArrowUpDown } from "lucide-react";
import { cn } from "@/components/ui/primitives";
import type { SortDir } from "./umb-directory-model";

export function UmbSortableHeader({
  className,
  label,
  active,
  dir,
  align = "left",
  onClick,
}: {
  className: string;
  label: string;
  active: boolean;
  dir: SortDir;
  align?: "left" | "right";
  onClick: () => void;
}) {
  return (
    <th
      scope="col"
      className={className}
      aria-sort={!active ? "none" : dir === "asc" ? "ascending" : "descending"}
    >
      <button
        type="button"
        onClick={onClick}
        className={cn(
          "inline-flex cursor-pointer items-center gap-1 uppercase tracking-wider transition-colors hover:text-foreground",
          align === "right" && "ml-auto justify-end",
          active && "text-foreground",
        )}
      >
        <span>{label}</span>
        {!active ? (
          <ArrowUpDown className="size-3 opacity-45" aria-hidden="true" />
        ) : dir === "asc" ? (
          <ArrowUp className="size-3" aria-hidden="true" />
        ) : (
          <ArrowDown className="size-3" aria-hidden="true" />
        )}
      </button>
    </th>
  );
}

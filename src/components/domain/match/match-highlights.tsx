import type { MatchHighlight } from "@/lib/match-highlights";

export function MatchHighlights({ items }: { items: MatchHighlight[] }) {
  // A single-set match has only its best run, which the stats already show.
  if (items.length < 2) return null;
  return (
    <ul aria-label="Match highlights" className="grid gap-px overflow-hidden rounded-xl border border-border bg-border sm:auto-cols-fr sm:grid-flow-col">
      {items.map((item) => (
        <li key={item.label} className="bg-card">
          {/* A plain anchor, so the browser fires hashchange and the set opens. */}
          <a
            href={`#set-${item.setNo}`}
            className="flex h-full items-center justify-between gap-3 px-4 py-3 text-foreground transition-colors hover:bg-accent/50 hover:text-foreground hover:no-underline sm:block"
          >
            <span className="block min-w-0">
              <span className="block text-xs text-muted-foreground">{item.label}</span>
              <span className="mt-0.5 block text-xs text-muted-foreground sm:hidden">{item.detail}</span>
            </span>
            <span className="block shrink-0 text-lg font-semibold tracking-tight sm:mt-0.5">{item.value}</span>
            <span className="mt-0.5 hidden text-xs text-muted-foreground sm:block">{item.detail}</span>
          </a>
        </li>
      ))}
    </ul>
  );
}

import Link from "@/components/ui/link";
import { ArrowRight, Sparkles } from "lucide-react";
import { Card } from "@/components/ui/card";
import { UmbCountryFlag } from "./umb-media";

export function CrossTourLinks({ pbaCode1, pbaCode2, name1, name2, nation1, nation2 }: {
  pbaCode1: string | null;
  pbaCode2: string | null;
  name1: string;
  name2: string;
  nation1: string;
  nation2: string;
}) {
  if (!pbaCode1 && !pbaCode2) return null;
  const h2hHref =
    pbaCode1 && pbaCode2
      ? `/compare?a=${encodeURIComponent(pbaCode1)}&b=${encodeURIComponent(pbaCode2)}`
      : null;

  return (
    <Card className="overflow-hidden" aria-label="PBA Tour player profiles">
      <header className="flex items-center gap-2 border-b border-border bg-secondary/40 px-4 py-3">
        <Sparkles className="size-3.5 text-[var(--pba)]" aria-hidden="true" />
        <h2 className="text-sm font-semibold text-foreground">PBA Tour Profiles</h2>
      </header>
      <div className="divide-y divide-border/60">
        {[
          { code: pbaCode1, name: name1, nation: nation1 },
          { code: pbaCode2, name: name2, nation: nation2 },
        ]
          .filter((item): item is { code: string; name: string; nation: string } => Boolean(item.code))
          .map((item) => (
            <Link
              key={item.code}
              href={`/players/${encodeURIComponent(item.code)}`}
              prefetch={false}
              className="flex items-center justify-between gap-2 px-4 py-3 text-xs font-medium text-foreground transition-colors hover:bg-accent/50 hover:no-underline"
            >
              <span className="inline-flex min-w-0 items-center gap-2">
                <UmbCountryFlag code={item.nation} />
                <span className="truncate">{item.name}</span>
              </span>
              <span className="inline-flex shrink-0 items-center gap-1 font-semibold text-[var(--pba)]">
                PBA Stats
                <ArrowRight className="size-3.5" aria-hidden="true" />
              </span>
            </Link>
          ))}
        {h2hHref && (
          <Link
            href={h2hHref}
            prefetch={false}
            className="flex items-center justify-between bg-secondary/25 px-4 py-3 text-xs font-semibold text-[var(--pba)] transition-colors hover:bg-accent/50 hover:no-underline"
          >
            <span>Compare Head-to-Head on PBA Hub</span>
            <ArrowRight className="size-3.5" aria-hidden="true" />
          </Link>
        )}
      </div>
    </Card>
  );
}

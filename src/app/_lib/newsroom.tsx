import { circuitTone } from "@/lib/circuit-tone";
import { cn } from "@/components/ui/primitives";

export function displayKicker(kicker: string | null, tagLabel: string): string | null {
  if (!kicker) return null;
  const k = kicker.trim().toLowerCase();
  const t = tagLabel.trim().toLowerCase();
  if (!k || k === t) return null;
  if (t === "team league" && /^(?:pba\s*)?team\s*league$/.test(k)) return null;
  if (t === "dream tour" && /^(?:pba\s*)?dream(?:\s*tour)?$/.test(k)) return null;
  return kicker.trim();
}

export function ArticleTag({ label, compact = false }: { label: string; compact?: boolean }) {
  return (
    <span
      className={cn(
        "inline-flex items-center border py-0.5 font-mono font-semibold uppercase tracking-wider",
        compact ? "rounded px-1.5 text-[9.5px]" : "rounded-md px-2 text-[10px]",
        circuitTone(label).badge,
      )}
    >
      {label}
    </span>
  );
}

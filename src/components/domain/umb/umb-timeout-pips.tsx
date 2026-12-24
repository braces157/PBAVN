import { cn } from "@/components/ui/primitives";

export function TimeoutPips({ used }: { used: number }) {
  const clamped = Math.max(0, Math.min(2, used));
  return (
    <span
      className="inline-flex items-center gap-1"
      title={`Timeouts used: ${clamped} of 2`}
      aria-label={`Timeouts used: ${clamped} of 2`}
    >
      <span className="text-[12px] uppercase tracking-wider text-zinc-500">TO</span>
      {[0, 1].map((idx) => (
        <span
          key={idx}
          aria-hidden="true"
          className={cn(
            "inline-block size-1.5 rounded-full",
            idx < clamped ? "bg-amber-400" : "bg-zinc-700",
          )}
        />
      ))}
    </span>
  );
}

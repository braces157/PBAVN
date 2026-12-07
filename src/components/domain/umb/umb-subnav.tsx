import { AlertCircle } from "lucide-react";
import { TabLinks, cn } from "@/components/ui/primitives";

export type UmbTab = "overview" | "live" | "schedule" | "players" | "rankings" | "none";

export function UmbSubnav({
  active,
  liveCount,
  className,
}: {
  active: UmbTab;
  liveCount?: number;
  className?: string;
}) {
  const activeHref =
    active === "overview"
      ? "/umb"
      : active === "live"
        ? "/umb/live"
        : active === "schedule"
          ? "/umb/schedule"
          : active === "players"
            ? "/umb/players"
            : active === "rankings"
              ? "/umb/rankings"
              : "";

  return (
    <TabLinks
      className={className}
      active={activeHref}
      items={[
        { href: "/umb", label: "Overview" },
        {
          href: "/umb/live",
          label: "Live",
          ...(typeof liveCount === "number" && liveCount > 0 ? { count: liveCount } : {}),
        },
        { href: "/umb/schedule", label: "Schedule" },
        { href: "/umb/players", label: "Players" },
        { href: "/umb/rankings", label: "Rankings" },
      ]}
    />
  );
}

export function UmbDegradedBanner({
  message,
  className,
}: {
  message?: string;
  className?: string;
}) {
  return (
    <div
      role="status"
      className={cn(
        "flex items-start gap-2.5 rounded-xl border border-amber-500/30 bg-amber-500/8 px-4 py-3 text-xs text-amber-900 dark:text-amber-300",
        className,
      )}
    >
      <AlertCircle className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
      <p className="leading-relaxed">
        {message ??
          "Upstream UMB / SOOP feeds are temporarily unavailable or running in offline mode. Cached or partial data is displayed where available."}
      </p>
    </div>
  );
}

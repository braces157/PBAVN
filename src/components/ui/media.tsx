import { initials } from "@/lib/format";
import { eventArtSrcSet, eventArtUrl } from "@/lib/event-art";
import { LEAGUES } from "@/lib/normalize";
import { SafeImage } from "./safe-image";
import { cn } from "./primitives";
import { flagClass } from "@/lib/flag";

export { PlayerAvatar, TeamLogo, clubBadge, type AvatarSize } from "./avatar";
export { flagClass };

export function leagueTagClass(league: string | null | undefined): string {
  const l = (league ?? "").trim().toUpperCase();
  if (l === "TLG" || l === "TEAM") return "t-team";
  if (l === "LPBA1" || l === "LPBA") return "t-lpba";
  if (l === "PBA2" || l === "DRM" || l === "DREAM") return "t-dream";
  return "t-pba";
}

export function InitialsPlate({
  name,
  dark = false,
  className,
}: {
  name: string;
  dark?: boolean;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "grid h-full w-full place-items-center",
        dark ? "bg-gradient-to-b from-zinc-900 to-zinc-950" : "bg-secondary",
        className,
      )}
      aria-hidden="true"
    >
      <span
        className={cn(
          "font-sans text-[clamp(16px,2.8vw,28px)] font-semibold tracking-wide",
          dark ? "text-zinc-300" : "text-muted-foreground",
        )}
      >
        {initials(name)}
      </span>
    </div>
  );
}

export function EventLogo({
  src,
  name,
  className,
}: {
  src?: string | null;
  name: string;
  className?: string;
}) {
  if (!src) return null;
  return (
    <span className={cn("inline-grid place-items-center", className)}>
      <SafeImage
        src={src}
        alt={name}
        className="max-h-full max-w-full object-contain"
        fallback={<span />}
      />
    </span>
  );
}

const CREST_SIZES = {
  sm: "h-9 w-9 text-[10px]",
  md: "h-11 w-11 text-xs",
  lg: "h-12 w-12 text-sm",
} as const;

export function EventCrest({
  src,
  league,
  name,
  alt,
  size = "md",
  className,
}: {
  src?: string | null;
  league: string;
  name?: string;
  alt?: string;
  size?: keyof typeof CREST_SIZES;
  className?: string;
}) {
  const entry = LEAGUES.find((item) => item.code === league);
  const tag = entry?.tag ?? (league || "PBA");
  const label = alt ?? name ?? tag;
  const resolved = src ? (eventArtUrl(src, 256) ?? src) : null;
  const resolvedSrcSet = src ? eventArtSrcSet(src, [384, 512]) : undefined;

  const fallback = (
    <span
      className={cn(
        "grid h-full w-full place-items-center rounded-lg font-mono text-xs font-semibold tracking-wide text-white",
        leagueTagClass(league),
      )}
    >
      {tag}
    </span>
  );

  if (!resolved) {
    return (
      <span
        role="img"
        className={cn("inline-grid shrink-0 place-items-center overflow-hidden rounded-lg", CREST_SIZES[size], className)}
        aria-label={label}
      >
        {fallback}
      </span>
    );
  }

  return (
    <span
      className={cn(
        "relative inline-grid shrink-0 place-items-center overflow-hidden rounded-lg border border-border bg-white dark:bg-zinc-900",
        CREST_SIZES[size],
        className,
      )}
    >
      {fallback}
      <SafeImage
        src={resolved}
        srcSet={resolvedSrcSet}
        alt={alt ?? ""}
        revealOnLoad
        className="absolute inset-0 h-full w-full bg-white object-contain p-1 dark:bg-zinc-900"
        fallback={null}
      />
    </span>
  );
}

const COUNTRIES: Record<string, string> = {
  KOR: "Korea", KR: "Korea",
  VNM: "Vietnam", VN: "Vietnam", VIE: "Vietnam",
  ESP: "Spain", ES: "Spain",
  BEL: "Belgium", BE: "Belgium",
  TUR: "Turkey", TR: "Turkey",
  NLD: "Netherlands", NL: "Netherlands", NED: "Netherlands",
  JPN: "Japan", JP: "Japan",
  GRE: "Greece", GR: "Greece", GRC: "Greece",
  COL: "Colombia", CO: "Colombia",
  ITA: "Italy", IT: "Italy",
  GER: "Germany", DE: "Germany", DEU: "Germany",
  FRA: "France", FR: "France",
  USA: "United States", US: "United States",
  MEX: "Mexico", MX: "Mexico",
  ECU: "Ecuador", EC: "Ecuador",
  EGY: "Egypt", EG: "Egypt",
  AUT: "Austria", AT: "Austria",
  DEN: "Denmark", DK: "Denmark", DNK: "Denmark",
  SWE: "Sweden", SE: "Sweden",
  POR: "Portugal", PT: "Portugal", PRT: "Portugal",
  PER: "Peru", PE: "Peru",
  CAM: "Cambodia", KHM: "Cambodia", KH: "Cambodia",
  CHN: "China", CN: "China",
};

export function NationFlag({ code }: { code: string | null | undefined }) {
  const trimmed = (code || "").trim().toUpperCase();
  if (!trimmed || trimmed === "—") return null;
  return <i className={flagClass(trimmed)} title={COUNTRIES[trimmed] ?? trimmed} aria-hidden="true" />;
}

export function NationPlate({ code, dark = false }: { code: string; dark?: boolean }) {
  const trimmed = (code || "").trim().toUpperCase();
  if (!trimmed || trimmed === "—") return null;
  const full = COUNTRIES[trimmed];
  return (
    <span
      title={full ?? trimmed}
      className={cn(
        "tnum inline-flex items-center gap-1.5 rounded-md border px-1.5 py-0.5 text-[10.5px] font-semibold uppercase tracking-[0.03em]",
        dark
          ? "border-zinc-700 bg-zinc-900 text-zinc-200"
          : "border-border bg-secondary text-foreground",
      )}
    >
      <i className={flagClass(trimmed)} aria-hidden="true" />
      <span>{trimmed}</span>
    </span>
  );
}

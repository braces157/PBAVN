import Link from "@/components/ui/link";
import { initials } from "@/lib/format";
import { SafeImage } from "@/components/ui/safe-image";
import { TeamLogo } from "@/components/ui/avatar";

export function StageAvatar({
  name,
  photo,
  logo,
  memCode,
  isTeam,
  leading,
  atTable = false,
  ballTone = "white",
}: {
  name: string;
  photo: string | null | undefined;
  logo?: string | null;
  memCode?: string | null;
  isTeam: boolean;
  leading: boolean;
  atTable?: boolean;
  ballTone?: "white" | "yellow";
}) {
  const activeRing =
    ballTone === "yellow"
      ? "border border-[#fbbf24] ring-2 ring-[#fbbf24]/45 shadow-[0_0_20px_rgba(251,191,36,0.32)]"
      : "border border-[#fbfaf6] ring-2 ring-white/40 shadow-[0_0_20px_rgba(255,255,255,0.28)]";

  if (isTeam) {
    return (
      <TeamLogo
        src={logo}
        name={name}
        size="lg"
        className={`size-12 bg-zinc-900/90 shadow-[0_10px_24px_rgba(0,0,0,0.6)] sm:size-14 ${
          atTable ? activeRing : "border-white/15"
        }`}
      />
    );
  }

  const badge = (
    <span
      className={`relative inline-grid size-10 shrink-0 place-items-center overflow-hidden rounded-full bg-zinc-900/95 font-sans text-xs font-semibold text-zinc-200 shadow-[0_10px_24px_rgba(0,0,0,0.65)] transition-[transform,border-color,box-shadow,opacity] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] sm:size-12 sm:text-sm ${
        atTable
          ? activeRing
          : leading
            ? "border border-red-400/50 ring-1 ring-red-500/25"
            : "border border-white/15 ring-1 ring-black/40"
      } ${memCode ? "group-hover/avatar:scale-105 group-hover/avatar:border-white/40" : ""}`}
    >
      <span aria-hidden="true">{initials(name)}</span>
      {photo && (
        <SafeImage
          src={photo}
          alt=""
          loading="eager"
          revealOnLoad
          className="absolute inset-0 h-full w-full object-cover object-top"
          fallback={null}
        />
      )}
    </span>
  );

  if (memCode) {
    return (
      <Link
        prefetch={false}
        href={`/players/${encodeURIComponent(memCode)}`}
        aria-hidden="true"
        tabIndex={-1}
        className="group/avatar shrink-0 rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/60"
      >
        {badge}
      </Link>
    );
  }

  return badge;
}

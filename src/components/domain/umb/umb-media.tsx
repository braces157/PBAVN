import { initials } from "@/lib/format";
import { flagClass } from "@/lib/flag";
import { SafeImage } from "@/components/ui/safe-image";
import { remoteImageProps } from "@/lib/remote-images";
import { cn } from "@/components/ui/primitives";
import { federationLabel, safeHttpsImageUrl, umbFlagCode } from "./umb-format";

const AVATAR_SIZES = {
  xs: "h-6 w-6 text-[9.5px]",
  sm: "h-8 w-8 text-[12px]",
  md: "h-11 w-11 text-xs",
  lg: "h-14 w-14 text-sm",
  xl: "h-20 w-20 text-lg",
} as const;

const AVATAR_PX = { xs: 24, sm: 32, md: 44, lg: 56, xl: 80 } as const;

export function UmbPlayerAvatar({
  photoUrl,
  name,
  size = "sm",
  ring = false,
  priority = false,
  className,
}: {
  photoUrl?: string | null;
  name: string;
  size?: keyof typeof AVATAR_SIZES;
  ring?: boolean;
  priority?: boolean;
  className?: string;
}) {
  const safeSrc = safeHttpsImageUrl(photoUrl);
  return (
    <span
      className={cn(
        "relative inline-grid shrink-0 place-items-center overflow-hidden rounded-full border border-border bg-secondary font-sans font-semibold text-muted-foreground",
        AVATAR_SIZES[size],
        ring && "ring-2 ring-amber-500/70 ring-offset-2 ring-offset-background",
        className,
      )}
    >
      <span aria-hidden="true">{initials(name)}</span>
      {safeSrc && (
        <SafeImage
          {...remoteImageProps(safeSrc, AVATAR_PX[size])}
          alt=""
          loading={priority ? "eager" : "lazy"}
          revealOnLoad
          className="absolute inset-0 h-full w-full object-cover object-top"
          fallback={null}
        />
      )}
    </span>
  );
}

const LOGO_SIZES = {
  sm: "h-9 w-9 text-[12px]",
  md: "h-11 w-11 text-xs",
  lg: "h-14 w-14 text-sm",
} as const;

const LOGO_PX = { sm: 36, md: 44, lg: 56 } as const;

export function UmbEventLogo({
  logoUrl,
  title,
  size = "md",
  priority = false,
  className,
}: {
  logoUrl?: string | null;
  title: string;
  size?: keyof typeof LOGO_SIZES;
  priority?: boolean;
  className?: string;
}) {
  const safeSrc = safeHttpsImageUrl(logoUrl);
  const fallback = (
    <span
      aria-hidden="true"
      className="grid h-full w-full place-items-center bg-zinc-900 font-mono font-bold tracking-wider text-zinc-100 dark:bg-zinc-800"
    >
      UMB
    </span>
  );

  return (
    <span
      className={cn(
        "relative inline-grid shrink-0 place-items-center overflow-hidden rounded-lg border border-border bg-white dark:bg-zinc-900",
        LOGO_SIZES[size],
        className,
      )}
    >
      {fallback}
      {safeSrc && (
        <SafeImage
          {...remoteImageProps(safeSrc, LOGO_PX[size])}
          alt={title}
          loading={priority ? "eager" : "lazy"}
          revealOnLoad
          className="absolute inset-0 h-full w-full bg-white object-contain p-1 dark:bg-zinc-900"
          fallback={null}
        />
      )}
    </span>
  );
}

export function UmbCountryFlag({ code }: { code: string | null | undefined }) {
  const normalized = umbFlagCode(code);
  if (!normalized) return null;
  return (
    <i
      className={flagClass(normalized)}
      title={federationLabel(normalized)}
      aria-hidden="true"
    />
  );
}

export function UmbCountryPlate({
  code,
  dark = false,
}: {
  code: string | null | undefined;
  dark?: boolean;
}) {
  const normalized = umbFlagCode(code);
  if (!normalized) return null;
  return (
    <span
      title={federationLabel(normalized)}
      className={cn(
        "tnum inline-flex items-center gap-1.5 rounded-md border px-1.5 py-0.5 text-[12px] font-semibold uppercase tracking-[0.03em]",
        dark
          ? "border-zinc-700 bg-zinc-900 text-zinc-200"
          : "border-border bg-secondary text-foreground",
      )}
    >
      <i className={flagClass(normalized)} aria-hidden="true" />
      <span>{normalized}</span>
    </span>
  );
}

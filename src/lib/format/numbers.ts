/**
 * Parse a number, or `null` when the text was never one.
 *
 * `Number("")` is 0, so a placeholder like "tbd" would otherwise read as a real
 * zero and be printed as one. Use this at the display edge; use `num` when a
 * zero default is genuinely wanted for arithmetic.
 */
export function toNumber(value: number | string | null | undefined): number | null {
  if (value === null || value === undefined || value === "") return null;
  if (typeof value === "number") return Number.isFinite(value) ? value : null;
  const digits = String(value).replace(/[^0-9.-]/g, "");
  if (digits === "" || digits === "-" || digits === ".") return null;
  const parsed = Number(digits);
  return Number.isFinite(parsed) ? parsed : null;
}

export function num(value: number | string | null | undefined, fallback = 0): number {
  return toNumber(value) ?? fallback;
}

export function int(value: number | string | null | undefined, fallback = 0): number {
  return Math.round(num(value, fallback));
}

/** Compact prize wording for dense UI: ₩216M, ₩111.5M, ₩150K. */
export function wonCompact(value: number | string | null | undefined): string {
  const n = toNumber(value);
  if (!n) return "—";
  const trim = (input: string) => input.replace(/\.0$/, "");
  if (n >= 1_000_000_000) return `₩${trim((n / 1_000_000_000).toFixed(1))}B`;
  if (n >= 1_000_000) return `₩${trim((n / 1_000_000).toFixed(1))}M`;
  if (n >= 1_000) return `₩${trim((n / 1_000).toFixed(0))}K`;
  return `₩${n}`;
}

/** 216000000 → "₩216,000,000" for tables. */
export function won(value: number | string | null | undefined): string {
  const n = toNumber(value);
  if (!n) return "—";
  return `₩${Math.round(n).toLocaleString("en-US")}`;
}

export function grouped(value: number | string | null | undefined): string {
  const n = toNumber(value);
  // A count that was never published is not zero.
  if (n === null) return "—";
  return n.toLocaleString("en-US");
}

/** Carom average, always three decimals — the sport's canonical precision. */
export function average(value: number | string | null | undefined): string {
  const n = toNumber(value);
  if (!n) return "—";
  return n.toFixed(3);
}

export function percent(value: number | string | null | undefined, digits = 1): string {
  const n = toNumber(value);
  if (!n) return "—";
  return `${n.toFixed(digits)}%`;
}

export function ordinal(value: number | string | null | undefined): string {
  const n = int(value);
  if (!n) return "—";
  const mod100 = n % 100;
  if (mod100 >= 11 && mod100 <= 13) return `${n}th`;
  switch (n % 10) {
    case 1:
      return `${n}st`;
    case 2:
      return `${n}nd`;
    case 3:
      return `${n}rd`;
    default:
      return `${n}th`;
  }
}

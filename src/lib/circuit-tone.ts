export type CircuitKey = "PBA" | "LPBA" | "DREAM" | "CHALLENGE" | "TEAM" | "OTHER";

export interface CircuitTone {
  key: CircuitKey;
  dot: string;
  text: string;
  badge: string;
}

const TONES: Record<CircuitKey, CircuitTone> = {
  PBA: {
    key: "PBA",
    dot: "bg-blue-500",
    text: "text-blue-700 dark:text-blue-400",
    badge: "bg-blue-500/10 text-blue-700 dark:text-blue-300 border-blue-500/25",
  },
  LPBA: {
    key: "LPBA",
    dot: "bg-pink-500",
    text: "text-pink-700 dark:text-pink-400",
    badge: "bg-pink-500/10 text-pink-700 dark:text-pink-300 border-pink-500/25",
  },
  DREAM: {
    key: "DREAM",
    dot: "bg-amber-500",
    text: "text-amber-700 dark:text-amber-400",
    badge: "bg-amber-500/10 text-amber-800 dark:text-amber-300 border-amber-500/25",
  },
  CHALLENGE: {
    key: "CHALLENGE",
    dot: "bg-amber-500",
    text: "text-amber-700 dark:text-amber-400",
    badge: "bg-amber-500/10 text-amber-800 dark:text-amber-300 border-amber-500/25",
  },
  TEAM: {
    key: "TEAM",
    dot: "bg-indigo-500",
    text: "text-indigo-700 dark:text-indigo-400",
    badge: "bg-indigo-500/10 text-indigo-700 dark:text-indigo-300 border-indigo-500/25",
  },
  OTHER: {
    key: "OTHER",
    dot: "bg-zinc-400",
    text: "text-muted-foreground",
    badge: "bg-secondary text-muted-foreground border-border",
  },
};

export function circuitKey(input: string | null | undefined): CircuitKey {
  const raw = (input ?? "").trim().toUpperCase();
  if (!raw) return "OTHER";
  if (raw === "LPBA" || raw === "LPBA1" || raw.includes("LPBA") || raw.includes("WOMEN")) {
    return "LPBA";
  }
  if (raw === "TEAM" || raw === "TLG" || raw.includes("TEAM")) {
    return "TEAM";
  }
  if (raw === "DREAM" || raw === "DRM" || raw === "PBA2" || raw.includes("DREAM")) {
    return "DREAM";
  }
  if (raw === "CHALLENGE" || raw === "CHL" || raw === "PBA3" || raw.includes("CHALLENGE")) {
    return "CHALLENGE";
  }
  if (raw === "PBA" || raw === "PBA1" || raw.includes("PBA") || raw.includes("MEN")) {
    return "PBA";
  }
  return "OTHER";
}

export function circuitTone(input: string | null | undefined): CircuitTone {
  return TONES[circuitKey(input)];
}

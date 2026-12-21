/** Shared markup primitives for the scoring terminal. No transport dependencies. */
export function clean(html: string): string {
  return html
    .replace(/<!--[\s\S]*?-->/g, " ")
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ");
}

export function withoutImages(html: string): string {
  return clean(html).replace(/<img\b[^>]*>/gi, " ");
}

const ENTITIES: Record<string, string> = {
  "&nbsp;": " ",
  "&amp;": "&",
  "&lt;": "<",
  "&gt;": ">",
  "&quot;": '"',
  "&#39;": "'",
  "&middot;": "·",
};

export function decodeEntities(value: string): string {
  return value.replace(/&[a-z#0-9]+;/gi, (entity) => ENTITIES[entity.toLowerCase()] ?? " ");
}

/** Visible text of a fragment, entities decoded, whitespace collapsed. */
export function text(fragment: string | null | undefined): string {
  if (!fragment) return "";
  return decodeEntities(fragment.replace(/<[^>]+>/g, " "))
    .replace(/\s+/g, " ")
    .trim();
}

export function span(html: string, className: string): string | null {
  const match = html.match(new RegExp(`class="${className}"[^>]*>([\\s\\S]*?)</span>`, "i"));
  return match ? text(match[1]) : null;
}

export function toNumber(value: unknown): number | null {
  if (typeof value === "number") return Number.isFinite(value) ? value : null;
  if (typeof value !== "string" || !value) return null;
  const cleaned = value.replace(/[^0-9.\-]/g, "");
  if (!cleaned || cleaned === "-" || cleaned === ".") return null;
  const parsed = Number(cleaned);
  return Number.isFinite(parsed) ? parsed : null;
}

const ROUNDS: Record<number, string> = {
  2: "Final",
  4: "Semi-final",
  8: "Quarter-final",
  16: "Round of 16",
  32: "Round of 32",
  64: "Round of 64",
  128: "Round of 128",
  256: "Round of 256",
  512: "Round of 512",
};

/** The round a bracket depth represents. */
export function bracketRound(bracketSize: number): string {
  return ROUNDS[bracketSize] ?? `Bracket of ${bracketSize}`;
}

export function qualifyingHeading(block: string): string | null {
  const raw = block.match(/<div class="tit_round"[^>]*>[\s\S]*?<strong[^>]*>([\s\S]*?)<\/strong>/i)?.[1];
  if (!raw) return null;
  const label = text(raw).toUpperCase();
  if (label === "Q") return "Qualifying";
  if (label === "PQ") return "Prelim Qualifying";
  if (label === "PPQ") return "Pre-Qualifying";
  return null;
}

/** Read the flag before stripping image tags. */
export function extractFlagNation(fragment: string): string | null {
  const match = fragment.match(/flags_big\/([a-z]{2})\.[a-z0-9]+/i);
  return match ? match[1].toUpperCase() : null;
}

export interface ResultSide {
  name: string;
  /** Member code, when the row carries one. */
  memCode: string | null;
  /** Sets won, or points in a single-game match. */
  sets: number | null;
  average: number | null;
  highRun: number | null;
  won: boolean;
}

/** LPBA early rounds publish points/innings instead of a set count. */
export function readScore(item: string) {
  const points = item.match(/<span[^>]*>\s*(\d+)\s*\/\s*\d+\s*<\/span>/i);
  return points
    ? { sets: toNumber(points[1]), isPointsFormat: true }
    : { sets: toNumber(span(item, "t_set")), isPointsFormat: false };
}

export function resultSides(block: string) {
  const members = block.match(/matchlayer\(\s*'([^']*)'\s*,\s*'([^']*)'\s*\)/i);
  const sides: ResultSide[] = [];
  let isPointsFormat = false;
  let slotIndex = 0;
  let incomplete = false;
  for (const item of block.split(/<li\b/i).slice(1)) {
    const name = span(item, "t_name");
    if (!name || /^player$/i.test(name)) continue;
    const rowSlot = slotIndex;
    slotIndex += 1;
    const score = readScore(item);
    if (score.sets === null) {
      incomplete = true;
      continue;
    }
    isPointsFormat ||= score.isPointsFormat;
    sides.push({
      name,
      memCode: members?.[rowSlot + 1] || null,
      sets: score.sets,
      average: toNumber(span(item, "t_avg")),
      highRun: toNumber(span(item, "t_high")),
      won: /class="icon_win"/i.test(item),
    });
  }
  return { sides, isPointsFormat, incomplete };
}

export function hasHangul(value: string | null | undefined): boolean {
  return Boolean(value && /[\uAC00-\uD7A3]/.test(value));
}

export function isPlaceholder(value: string | null | undefined): boolean {
  if (!value) return true;
  return /^(tbd|tba|n\/a|null|undefined|-|—|미정|없음|추후|0)$/i.test(value.trim());
}

/** Clean full-width Unicode glyphs and stray mojibake question marks from upstream labels. */
export function cleanDisplayText(value: string | null | undefined): string {
  if (!value) return "";
  return value
    .normalize("NFKC")
    .replace(/\uFFFD/g, " ")
    .replace(/([A-Za-z0-9])\?([A-Za-z0-9])/g, "$1 $2")
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * Clean a player's display name: normalize full-width characters, remove stray
 * encoding artifacts (`Sung-ki?JUNG`), and strip upstream disambiguation digits
 * appended after the family name (`Won-jun CHOI1` -> `Won-jun CHOI`).
 */
export function cleanPlayerName(value: string | null | undefined): string {
  const cleaned = cleanDisplayText(value);
  if (!cleaned) return "";
  return cleaned
    .replace(/\?+/g, " ")
    .replace(/([A-Za-z\uAC00-\uD7A3])\s*[1-9]+$/, "$1")
    // Upstream lower-cases hyphenated given-name parts (`Quoc-nguyen` -> `Quoc-Nguyen`).
    .replace(/([A-Za-z])-([a-z])/g, (_, a: string, b: string) => `${a}-${b.toUpperCase()}`)
    .replace(/\s+/g, " ")
    .trim();
}

const SURNAME_PARTICLES = new Set(["de", "del", "della", "da", "di", "van", "von", "la", "le", "el", "al"]);

function titleCaseToken(token: string): string {
  return token
    .split("-")
    .map((seg) => (seg ? seg[0].toUpperCase() + seg.slice(1).toLowerCase() : seg))
    .join("-");
}

/**
 * Format a player's display name under one consistent rule: Western `Given Surname`
 * in clean Title Case (`Keon-Hwi CHO` -> `Keon-Hwi Cho`, `Quoc-nguyen NGUYEN` ->
 * `Quoc-Nguyen Nguyen`, `Frederic CAUDRON` -> `Frederic Caudron`). Leading 2-3
 * letter abbreviated initials (`SM Son`) are preserved when no full name exists.
 */
export function formatPlayerName(value: string | null | undefined): string {
  const cleaned = cleanPlayerName(value);
  if (!cleaned || hasHangul(cleaned)) return cleaned;
  const parts = cleaned.split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "";
  if (parts.length === 1) {
    return /^[A-ZÀ-Ý-]{3,}$/.test(parts[0]) ? titleCaseToken(parts[0]) : parts[0];
  }
  const allCapsWhole = parts.every((p) => /^[A-ZÀ-Ý'-]{2,}$/.test(p));
  return parts
    .map((part, idx) => {
      if (idx === 0 && !allCapsWhole && /^[A-Z]{2,3}$/.test(part)) {
        return part;
      }
      if (/^[A-ZÀ-Ý'-]{2,}$/.test(part)) {
        if (idx > 0 && idx < parts.length - 1 && SURNAME_PARTICLES.has(part.toLowerCase())) {
          return part.toLowerCase();
        }
        return titleCaseToken(part);
      }
      return part;
    })
    .join(" ");
}

/**
 * Split a canonical `Given Surname` name into `{ given, surname }` for hero
 * broadcast typography and compact table tabs, keeping multi-word surname
 * particles (`de Bruijn`) together.
 */
export function splitPlayerName(value: string | null | undefined): { given: string; surname: string } {
  const formatted = formatPlayerName(value);
  const parts = formatted.split(/\s+/).filter(Boolean);
  if (parts.length <= 1) {
    const dotted = /^((?:[A-Za-z]\.)+)([A-Za-z][A-Za-z'-]+)$/.exec(formatted);
    if (dotted) return { given: dotted[1].toUpperCase(), surname: dotted[2] };
    return { given: "", surname: formatted || "Player" };
  }
  if (parts.length >= 3 && SURNAME_PARTICLES.has(parts[parts.length - 2].toLowerCase())) {
    return {
      given: parts.slice(0, -2).join(" "),
      surname: parts.slice(-2).join(" "),
    };
  }
  return {
    given: parts.slice(0, -1).join(" "),
    surname: parts[parts.length - 1],
  };
}

/** Expand cryptic upstream round codes (`Q`, `PQ`, `PPQ`, `R32`) into clear English labels. */
export function formatRoundLabel(round: string | null | undefined): string {
  const s = (round ?? "").trim();
  if (!s) return "Tour";
  if (/^PPQ$/i.test(s)) return "Pre-Qualifying";
  if (/^PQ$/i.test(s)) return "Prelim Qualifying";
  if (/^Q$/i.test(s)) return "Qualifying";
  const qNum = /^Q(\d+)$/i.exec(s);
  if (qNum) return `Qualifying ${qNum[1]}`;
  if (/^QF$/i.test(s)) return "Quarter-final";
  if (/^SF$/i.test(s)) return "Semi-final";
  const rNum = /^R(\d+)$/i.exec(s);
  if (rNum) return `Round of ${rNum[1]}`;
  return s;
}

/** True when a round is a preliminary/qualifying wave rather than the main draw. */
export function isQualifyingRound(round: string | null | undefined): boolean {
  const s = (round ?? "").trim();
  return /^(?:P?PQ|Q\d*|Pre-?Qualifying|Prelim Qualifying|Qualifying(?:\s*\d+)?)$/i.test(s);
}

/** Upstream duplicates every label in EN and KO; prefer EN, fall back gracefully. */
export function pick(en: string | null | undefined, ko: string | null | undefined): string {
  const english = cleanDisplayText(en);
  if (!isPlaceholder(english)) return english;
  const korean = cleanDisplayText(ko);
  if (!isPlaceholder(korean)) return korean;
  return "—";
}

export function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

/** "Kyong-min KANG" → "K. KANG" for narrow columns. */
export function shortName(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length < 2) return name;
  return `${parts[0][0]}. ${parts.slice(1).join(" ")}`;
}

export function stripTags(html: string | null | undefined): string {
  if (!html) return "";
  return html
    .replace(/<[^>]*>/g, " ")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/\s+/g, " ")
    .trim();
}

export function excerpt(html: string | null | undefined, length = 180): string {
  const text = stripTags(html);
  if (text.length <= length) return text;
  return `${text.slice(0, length).replace(/\s+\S*$/, "")}…`;
}

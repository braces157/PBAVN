function prizeAmount(text: string): string | null {
  const prefix = /^final\s+winner\s*:/i.test(text) ? "1st " : "";
  const million = /(\d+(?:\.\d+)?)\s*million/i.exec(text);
  if (million) {
    const n = Number(million[1]);
    if (Number.isFinite(n)) {
      const formatted = n >= 1000 ? `₩${+(n / 1000).toFixed(1)}B` : `₩${n}M`;
      return `${prefix}${formatted}`;
    }
  }
  const billion = /(\d+(?:\.\d+)?)\s*billion/i.exec(text);
  if (billion) {
    const n = Number(billion[1]);
    if (Number.isFinite(n)) return `${prefix}₩${n}B`;
  }
  const eok = /(\d+(?:\.\d+)?)\s*억/.exec(text);
  if (eok) {
    const n = Number(eok[1]);
    if (Number.isFinite(n)) {
      const m = n * 100;
      const formatted = m >= 1000 ? `₩${+(m / 1000).toFixed(1)}B` : `₩${m}M`;
      return `${prefix}${formatted}`;
    }
  }
  return null;
}

export function shortPrize(value: string): string {
  const text = value.trim();
  if (!text || text === "—") return "—";
  return prizeAmount(text) ?? (text.length > 20 ? `${text.slice(0, 18)}…` : text);
}

export function compactPrize(value: string): string | null {
  const text = value.trim();
  if (!text || text === "—") return null;
  return prizeAmount(text) ?? (text.length > 22 ? `${text.slice(0, 20)}…` : text);
}

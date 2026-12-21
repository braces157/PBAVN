function kstMinutesNow(now: Date): number | null {
  try {
    const parts = new Intl.DateTimeFormat("en-GB", {
      timeZone: "Asia/Seoul",
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
    }).formatToParts(now);
    const h = Number(parts.find((p) => p.type === "hour")?.value);
    const m = Number(parts.find((p) => p.type === "minute")?.value);
    if (!Number.isFinite(h) || !Number.isFinite(m)) return null;
    return h * 60 + m;
  } catch {
    return null;
  }
}

export function formatCountdown(clock: string, now = new Date()): string | null {
  const match = /^(\d{1,2}):(\d{2})$/.exec(clock.trim());
  if (!match || Number(match[1]) >= 24 || Number(match[2]) >= 60) return null;
  const nowMin = kstMinutesNow(now);
  if (nowMin === null) return null;
  const diff = Number(match[1]) * 60 + Number(match[2]) - nowMin;
  if (diff <= 0 && diff > -15) return "Starting now";
  if (diff <= 0) return "Delayed";
  if (diff < 60) return `Starts in ${diff}m`;
  const hrs = Math.floor(diff / 60);
  const mins = diff % 60;
  return mins > 0 ? `Starts in ${hrs}h ${mins}m` : `Starts in ${hrs}h`;
}

export function compactStageLabel(label: string): string {
  const lower = label.trim().toLowerCase();
  if (lower === "quarter-final" || lower === "quarterfinal") return "QF";
  if (lower === "semi-final" || lower === "semifinal") return "SF";
  if (lower === "round of 16") return "R16";
  if (lower === "round of 32") return "R32";
  if (lower === "round of 64") return "R64";
  if (lower === "round of 128") return "R128";
  if (lower === "round of 256") return "R256";
  if (lower === "team league") return "TLG";
  return label;
}

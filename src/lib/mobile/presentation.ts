import { cleanDisplayText, fmtRange, num, toNumber } from "@/lib/format";
import { leagueName } from "@/lib/normalize";
import { calendarSeasons, seasonTitle } from "@/lib/pba/calendar";
import { getCurrentSeason } from "@/lib/pba/service";

export type Params = Record<string, string | undefined>;
export type Link = { title: string; to: string };
export type Choice = { value: string; label: string };
export type Filter = { key: string; label: string; value: string; options: Choice[]; reset?: string[] };
export type Side = {
  name: string; score?: string; player?: string; nation?: string | null;
  photo?: string | null; winner?: boolean; note?: string;
  average?: number | null; highRun?: number | null;
};
export type Row = {
  title: string; subtitle?: string; note?: string; to?: string; rank?: number;
  value?: string; detail?: string; nation?: string | null; photo?: string | null; player?: string;
  sides?: Side[]; at?: string | null; left?: string; right?: string; image?: string | null;
  result?: { circuit:string; round:string; href:string };
};
export type Section = {
  title: string; caption?: string; rows: Row[]; kind?: "rank" | "facts" | "story" | "compare" | "innings";
  labels?: string[];
};
export type Page = {
  title: string; subtitle?: string; image?: string | null; filters?: Filter[]; actions?: Link[];
  sections: Section[]; hero?: Side[]; partial?: boolean; empty?: string; refresh?: number; venueTimeZone?: string | null;
};

export const str = (value: unknown) => String(value ?? "").trim();
export const join = (...values: unknown[]) => values.map(str).filter(v => v && v !== "—").join(" · ");
export const metric = (value: unknown, digits = 0, suffix = "") => {
  if (value == null || str(value) === "") return "—";
  const n = toNumber(str(value));
  return n == null ? "—" : n.toLocaleString("en-US", { minimumFractionDigits: digits, maximumFractionDigits: digits }) + suffix;
};
export const avg = (n: unknown) => metric(n, 3);
export const pct = (n: unknown) => metric(n, 1, "%");
export const cash = (n: number | null | undefined) => n == null ? "—" : "₩" + metric(n);
export const pba = (code?: string | null) => code && /^M\d+$/i.test(code) ? "pba:" + code : undefined;
export const umb = (no?: number | null) => no && no > 0 ? "umb:" + no : undefined;
export const clean = (text?: string | null) => cleanDisplayText(text) || "—";
export const opt = (value: string | number, label: string): Choice => ({ value: str(value), label });
export const pick = (options: Choice[], value?: string) => options.find(o => o.value === value) ?? options[0];
export const link = (topic: string, params: Record<string, string | number | undefined | null> = {}) => {
  const query = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) if (v != null && v !== "") query.set(k, str(v));
  return query.size ? topic + "?" + query.toString() : topic;
};
export const filter = (key: string, label: string, value: string, options: Choice[], reset?: string[]): Filter =>
  ({ key, label, value, options, reset });
export function facts(title: string, values: Record<string, unknown>): Section {
  return { title, kind: "facts", rows: Object.entries(values)
    .filter(([, v]) => v != null && str(v) !== "" && str(v) !== "—")
    .map(([title, value]) => ({ title, value: str(value) })) };
}
export const comp = (title: string, left: unknown, right: unknown): Row => ({
  title, left: str(left) || "—", right: str(right) || "—",
});
export const leagues = ["PBA1", "LPBA1", "PBA2", "PBA3"].map(code => opt(code, leagueName(code)));
export const seasonOptions = () => calendarSeasons().map(s => opt(s.code, seasonTitle(s.code)));
export async function seasonFor(q: Params) {
  const choices = seasonOptions();
  const season = pick(choices, q.season ?? (await getCurrentSeason()).SeasonCode);
  return { season: season.value, seasonFilter: filter("season", "Season", season.value, choices, ["tour", "round", "club", "day"]) };
}
export function pageNo(q: Params) {
  return Math.max(1, Math.min(250, Math.floor(num(q.page, 1))));
}
export function kst(value?: string | null) {
  const match = /^(\d{2}|\d{4})-(\d\d)-(\d\d)[ T](\d\d?):(\d\d)/.exec(value ?? "");
  if (!match) return null;
  const stamp = Date.parse((match[1].length === 2 ? "20" : "") + match[1] + "-" + match[2] + "-" +
    match[3] + "T" + match[4].padStart(2, "0") + ":" + match[5] + ":00+09:00");
  return Number.isFinite(stamp) ? new Date(stamp).toISOString() : null;
}
export const range = (start: string | Date | null, end: string | Date | null) => fmtRange(start, end);

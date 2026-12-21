import type { UmbMatchPlayer } from "@/lib/umb/types";
import { umbFlagCode } from "./umb-format.ts";

export type ScheduleViewMode = "chronological" | "players";

export const GAME_NO_RE = /^\d{1,6}$/;
const ISO_DAY_RE = /^\d{4}-\d{2}-\d{2}$/;

export function parseScheduleParams(sp: URLSearchParams, defaultGameNo: number | null) {
  const rawCountry = sp.get("country");
  const normCountry = rawCountry ? umbFlagCode(rawCountry) : "";
  const country = normCountry && /^[A-Z]{2}$/.test(normCountry) ? normCountry : "ALL";
  const viewMode: ScheduleViewMode = sp.get("view") === "players" ? "players" : "chronological";
  const rawDay = sp.get("day");
  const selectedDay =
    rawDay === "all"
      ? "all"
      : rawDay && ISO_DAY_RE.test(rawDay)
        ? rawDay
        : "auto";
  const rawGameNo = sp.get("gameNo");
  const gameNo =
    rawGameNo && GAME_NO_RE.test(rawGameNo) && Number(rawGameNo) > 0 ? Number(rawGameNo) : defaultGameNo;
  return { country, viewMode, selectedDay, gameNo };
}

export function serializeScheduleParams(
  { gameNo, country, viewMode, selectedDay }: ReturnType<typeof parseScheduleParams>,
  defaultGameNo: number | null,
) {
  const params = new URLSearchParams();
  if (gameNo !== null && gameNo !== defaultGameNo) params.set("gameNo", String(gameNo));
  if (country !== "ALL") params.set("country", country);
  if (viewMode !== "chronological") params.set("view", viewMode);
  if (selectedDay !== "auto") params.set("day", selectedDay);
  return params.toString();
}

export function resultLabel(result: UmbMatchPlayer["result"]) {
  return { WIN: "W", LOSE: "L", DRAW: "D", NONE: "—" }[result];
}

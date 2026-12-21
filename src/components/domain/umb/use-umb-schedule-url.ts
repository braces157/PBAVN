import { useSearchParams } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { parseScheduleParams, serializeScheduleParams, type ScheduleViewMode } from "./umb-schedule-params";

export function useUmbScheduleUrl(defaultGameNo: number | null) {
  const searchParams = useSearchParams();
  const parsedInitial = parseScheduleParams(searchParams, defaultGameNo);

  const [selectedGameNo, setSelectedGameNo] = useState<number | null>(parsedInitial.gameNo);
  const [country, setCountry] = useState<string>(parsedInitial.country);
  const [viewMode, setViewMode] = useState<ScheduleViewMode>(parsedInitial.viewMode);
  const [selectedDay, setSelectedDay] = useState<string>(parsedInitial.selectedDay);
  const searchKey = searchParams.toString();
  const prevSearchKeyRef = useRef(searchKey);
  useEffect(() => {
    if (prevSearchKeyRef.current === searchKey) return;
    prevSearchKeyRef.current = searchKey;
    const next = parseScheduleParams(searchParams, defaultGameNo);
    setCountry(next.country);
    setViewMode(next.viewMode);
    setSelectedDay(next.selectedDay);
    setSelectedGameNo(next.gameNo);
  }, [searchKey, searchParams, defaultGameNo]);

  // Keep browser URL cleanly synced when tournament, country, view, or explicit day changes.
  useEffect(() => {
    if (typeof window === "undefined") return;
    const qs = serializeScheduleParams({
      gameNo: selectedGameNo, country, viewMode, selectedDay,
    }, defaultGameNo);
    const targetUrl = qs ? `/umb/schedule?${qs}` : "/umb/schedule";
    if (window.location.pathname + window.location.search !== targetUrl) {
      prevSearchKeyRef.current = qs;
      window.history.replaceState(null, "", targetUrl);
    }
  }, [selectedGameNo, defaultGameNo, country, viewMode, selectedDay]);

  return {
    selectedGameNo, setSelectedGameNo, country, setCountry, viewMode, setViewMode,
    selectedDay, setSelectedDay,
  };
}

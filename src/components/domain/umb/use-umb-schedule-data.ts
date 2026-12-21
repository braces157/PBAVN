import { useEffect, useRef, useState, type ReactNode } from "react";
import type { UmbLiveFeed, UmbLiveTable, UmbMatch, UmbTournament } from "@/lib/umb/types";
import { isTournamentLive } from "./umb-format";
import { drawForGame } from "./umb-schedule-model";
import { liveSignature } from "./umb-live-board-model";

interface ScheduleDraw {
  selectedTournament: UmbTournament | null;
  matches: UmbMatch[];
  pbaCodeByPlayerKey: Record<string, string>;
  header: ReactNode;
}

export interface ScheduleProps {
  defaultDraw: ScheduleDraw;
  tournaments: UmbTournament[];
  fallbackHeader: ReactNode;
  loadDrawAction: (gameNo: number) => Promise<ScheduleDraw | null>;
  reachable: boolean;
}

export function useUmbScheduleData(gameNo: number | null, {
  defaultDraw, tournaments, fallbackHeader, loadDrawAction, reachable,
}: ScheduleProps) {
  const [loaded, setLoaded] = useState<ScheduleDraw | null>(null);
  const [failedGame, setFailedGame] = useState<number | null>(null);
  const [overlay, setOverlay] = useState<{ gameNo: number; tables: UmbLiveTable[] } | null>(null);
  const generation = useRef(0);
  const loadedState = useRef<{ gameNo: number; status: string } | null>(null);

  // Gate at render time as well as on resolution. Effects run after the first switched render.
  const draw = drawForGame(gameNo, loaded) ?? drawForGame(gameNo, defaultDraw);
  const selectedTournament = draw?.selectedTournament ?? tournaments.find(t => t.gameNo === gameNo) ?? null;
  const live = Boolean(selectedTournament && isTournamentLive(selectedTournament));
  const failed = gameNo !== null && (failedGame === gameNo || (draw === defaultDraw && !reachable));

  useEffect(() => {
    if (gameNo === null) return;
    let poll: AbortController | undefined;
    let lastSignature: string | undefined;
    let ticks = 0;
    let cancelled = false;
    let finished = false;
    const refresh = async () => {
      // Server actions cannot abort transport. Invalidate superseded results before committing.
      const current = ++generation.current;
      const next = await loadDrawAction(gameNo).catch(() => null);
      if (cancelled || generation.current !== current) return;
      if (!drawForGame(gameNo, next)) {
        setFailedGame(gameNo);
        return;
      }
      finished = next?.selectedTournament?.status === "FINISHED";
      if (next?.selectedTournament) {
        loadedState.current = { gameNo, status: next.selectedTournament.status };
      }
      setLoaded(next);
      setFailedGame(null);
    };

    const pullLive = async (fresh: boolean) => {
      poll?.abort();
      poll = new AbortController();
      const { signal } = poll;
      try {
        const url = "/api/umb/live?mode=poll" + (fresh ? "&fresh=1" : "");
        const response = await fetch(url, { cache: "no-store", signal });
        if (!response.ok || signal.aborted) return;
        const data: Partial<UmbLiveFeed> = await response.json();
        if (signal.aborted || data.reachable === false || !data.tables) return;
        const tables = data.activeTournament?.gameNo === gameNo ? data.tables : [];
        setOverlay({ gameNo, tables });
        const signature = liveSignature(tables);
        if (!fresh && lastSignature !== undefined && signature !== lastSignature) void refresh();
        lastSignature = signature;
      } catch {
        // A missing overlay should not hide a usable draw.
      }
    };

    if (loadedState.current?.gameNo === gameNo) {
      finished = loadedState.current.status === "FINISHED";
    } else if (gameNo !== defaultDraw.selectedTournament?.gameNo || !reachable) {
      void refresh();
    } else {
      finished = defaultDraw.selectedTournament.status === "FINISHED";
    }
    if (live) void pullLive(false);
    const resume = () => {
      if (!finished) void refresh();
      if (live) void pullLive(true);
    };
    const onVisibility = () => {
      if (document.visibilityState === "visible") resume();
    };
    const onPageShow = (event: PageTransitionEvent) => {
      if (event.persisted) resume();
    };
    const timer = setInterval(() => {
      if (document.visibilityState === "hidden") return;
      const periodic = ++ticks % 2 === 0;
      if (periodic && !finished) void refresh();
      if (live) void pullLive(periodic);
    }, 30_000);
    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("pageshow", onPageShow);
    return () => {
      cancelled = true;
      poll?.abort();
      clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("pageshow", onPageShow);
    };
  }, [gameNo, defaultDraw, live, loadDrawAction, reachable]);

  return {
    selectedTournament,
    matches: draw?.matches ?? [],
    pbaCodeByPlayerKey: draw?.pbaCodeByPlayerKey ?? {},
    header: draw?.header ?? fallbackHeader,
    liveTables: live && overlay?.gameNo === gameNo ? overlay.tables : [],
    loadingTournament: gameNo !== null && !draw && !failed,
    failed,
  };
}

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import type { UmbLiveFeed, UmbLiveTable, UmbLiveStream, UmbMatchRecord, UmbMatchPlayer } from "@/lib/umb/types";
import { isLiveTableActive } from "./umb-format";
import { findMatchStream, findMatchTable } from "./umb-match-identity";
import { hasFinalResult, shouldCheckRecord } from "./umb-live-match-model";

const POLL_INTERVAL_MS = 15_000;

export function useUmbLiveMatch({
  matchNo, tableNo, initialPlayers, initialTable, initialStream, isInitiallyLive,
  fallbackBroadNo, fallbackLiveId, stageTarget,
}: {
  matchNo: number;
  tableNo: number;
  initialPlayers: UmbMatchPlayer[];
  initialTable: UmbLiveTable | null;
  initialStream: UmbLiveStream | null;
  isInitiallyLive: boolean;
  fallbackBroadNo: number;
  fallbackLiveId: string;
  stageTarget: number | null;
}) {
  const router = useRouter();
  const [table, setTable] = useState<UmbLiveTable | null>(initialTable);
  const [stream, setStream] = useState<UmbLiveStream | null>(initialStream);
  const [refreshing, setRefreshing] = useState(false);
  const [elapsedSec, setElapsedSec] = useState(0);
  const [nowMs, setNowMs] = useState<number | null>(null);
  const [finalizing, setFinalizing] = useState(false);
  const wasLive = useRef(isInitiallyLive || Boolean(initialTable && isLiveTableActive(initialTable)));
  const request = useRef<AbortController | null>(null);

  const syncLive = useCallback(async (fresh = false) => {
    request.current?.abort();
    const controller = new AbortController();
    request.current = controller;
    const { signal } = controller;
    setRefreshing(true);
    try {
      const url = fresh ? "/api/umb/live?mode=poll&fresh=1" : "/api/umb/live?mode=poll";
      const res = await fetch(url, { cache: "no-store", signal });
      if (!res.ok || signal.aborted) return;
      const data: Partial<UmbLiveFeed> = await res.json();
      if (signal.aborted || data.reachable === false || !data.tables) return;

      const matched = findMatchTable(data.tables, matchNo, tableNo, initialPlayers);
      if (matched && isLiveTableActive(matched)) wasLive.current = true;
      if (matched) setTable(matched);
      if (data.streams) {
        setStream(findMatchStream(
          data.streams, matchNo, matched?.tableNo ?? tableNo,
          matched?.liveId || fallbackLiveId, matched?.broadNo || fallbackBroadNo,
        ));
      }
      setElapsedSec(0);

      // A refresh can still serve an earlier record. Retry until the server replaces this view.
      if (shouldCheckRecord(wasLive.current, matched, stageTarget)) {
        const result = await fetch("/api/umb/match/" + matchNo + "?fresh=1", { cache: "no-store", signal });
        if (!result.ok || signal.aborted) return;
        const { record }: { record?: UmbMatchRecord | null } = await result.json();
        if (!signal.aborted && record?.matchNo === matchNo && hasFinalResult(record.players)) {
          setFinalizing(true);
          router.refresh();
        }
      }
    } catch {
      // Keep the last good data on a transient failure or superseded request.
    } finally {
      if (request.current === controller) setRefreshing(false);
    }
  }, [matchNo, tableNo, initialPlayers, stageTarget, fallbackLiveId, fallbackBroadNo, router]);

  useEffect(() => {
    setNowMs(Date.now());
    const onVisibility = () => {
      if (document.visibilityState === "visible") void syncLive(true);
    };
    const onPageShow = (e: PageTransitionEvent) => {
      if (e.persisted) void syncLive(true);
    };
    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("pageshow", onPageShow);

    const poll = setInterval(() => {
      if (typeof document !== "undefined" && document.visibilityState === "hidden") return;
      void syncLive(false);
    }, POLL_INTERVAL_MS);
    return () => {
      request.current?.abort();
      clearInterval(poll);
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("pageshow", onPageShow);
    };
  }, [syncLive]);

  useEffect(() => {
    const tick = setInterval(() => {
      setElapsedSec((prev) => prev + 1);
      setNowMs(Date.now());
    }, 1000);
    return () => clearInterval(tick);
  }, []);

  return { table, stream, refreshing, elapsedSec, nowMs, finalizing, syncLive };
}

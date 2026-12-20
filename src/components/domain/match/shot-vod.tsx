"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { preconnect } from "react-dom";
import { ChevronLeft, ChevronRight } from "lucide-react";
import type { AnalysedSet } from "@/lib/match";
import { checkedReplay, shotVideoUrls, type Shot } from "@/lib/replay";

const YT_ORIGIN = "https://www.youtube.com";
const YT_PRECONNECT_ORIGINS = ["https://www.youtube.com", "https://i.ytimg.com"];

function warmYouTube() {
  for (const origin of YT_PRECONNECT_ORIGINS) preconnect(origin);
}

function turnKey(setNo: number, inning: number, player: 0 | 1) {
  return `${setNo}:${inning}:${player}`;
}

type ReplayState = {
  active: boolean;
  firstByTurn: Map<string, Shot>;
  select: (shot: Shot, trigger?: HTMLButtonElement | null) => void;
};

const ReplayShots = createContext<ReplayState>({
  active: false,
  firstByTurn: new Map(),
  select: () => {},
});

export function TurnVideo({ set, inning, player, children }: {
  set: AnalysedSet; inning: number; player: 0 | 1; children: React.ReactNode;
}) {
  const { active, firstByTurn, select } = useContext(ReplayShots);
  const shot = active ? firstByTurn.get(turnKey(set.setNo, inning, player)) : undefined;
  if (!shot) return <>{children}</>;
  return (
    <button
      type="button"
      onClick={(event) => select(shot, event.currentTarget)}
      className="cursor-pointer rounded-md px-1 text-left underline decoration-[var(--pba)]/45 decoration-dotted underline-offset-4 ring-offset-2 transition hover:bg-[var(--pba)]/10 hover:decoration-[var(--pba)] focus:outline-none focus:ring-2 focus:ring-[var(--pba)]"
      aria-label={`Watch inning ${inning} replay`}
      title={`Play inning ${inning} replay`}
    >
      {children}
    </button>
  );
}

function YouTubeShotPlayer({ initialShot, shot }: { initialShot: Shot; shot: Shot | null }) {
  const frame = useRef<HTMLIFrameElement>(null);
  const ready = useRef(false);
  const loadedVideo = useRef(initialShot.video);
  const pending = useRef<{ video: string; start: number } | null>(null);
  const lastCommandKey = useRef<string | null>(shot ? `${shot.video}:${shot.time}` : null);

  const initialSrc = useRef(
    (() => {
      const start = Math.max(0, initialShot.time - 2);
      const autoplay = shot !== null ? 1 : 0;
      const origin = typeof window === "undefined" ? "" : `&origin=${encodeURIComponent(window.location.origin)}`;
      return `${YT_ORIGIN}/embed/${initialShot.video}?start=${start}&autoplay=${autoplay}&enablejsapi=1&playsinline=1&rel=0&iv_load_policy=3${origin}`;
    })(),
  );

  const sendCommand = useCallback((func: string, args: unknown[] = []) => {
    frame.current?.contentWindow?.postMessage(JSON.stringify({ event: "command", func, args }), YT_ORIGIN);
  }, []);

  const playTarget = useCallback((video: string, start: number) => {
    if (video !== loadedVideo.current) {
      loadedVideo.current = video;
      sendCommand("loadVideoById", [video, start]);
    } else {
      sendCommand("seekTo", [start, true]);
      sendCommand("playVideo", []);
    }
  }, [sendCommand]);

  const handleLoad = useCallback(() => {
    // Subscribing tells the embed player to emit onReady/initialDelivery events over postMessage.
    frame.current?.contentWindow?.postMessage(
      JSON.stringify({ event: "listening", id: 1, channel: "widget" }),
      YT_ORIGIN,
    );
  }, []);

  useEffect(() => {
    const onMessage = (event: MessageEvent) => {
      if (event.origin !== YT_ORIGIN || event.source !== frame.current?.contentWindow) return;
      if (typeof event.data !== "string") return;
      let data: { event?: string };
      try {
        data = JSON.parse(event.data);
      } catch {
        return;
      }
      if (data.event === "onReady" || data.event === "initialDelivery" || data.event === "infoDelivery") {
        ready.current = true;
        if (pending.current) {
          const next = pending.current;
          pending.current = null;
          playTarget(next.video, next.start);
        }
      }
    };
    window.addEventListener("message", onMessage);
    return () => window.removeEventListener("message", onMessage);
  }, [playTarget]);

  useEffect(() => {
    if (!shot) {
      pending.current = null;
      lastCommandKey.current = null;
      if (ready.current) sendCommand("pauseVideo");
      return;
    }
    const key = `${shot.video}:${shot.time}`;
    // Skip duplicate commands on initial autoplay mount (and React Strict Mode re-invocation).
    if (lastCommandKey.current === key) return;
    lastCommandKey.current = key;

    const start = Math.max(0, shot.time - 2);
    if (!ready.current) {
      pending.current = { video: shot.video, start };
      return;
    }
    playTarget(shot.video, start);
  }, [shot, playTarget, sendCommand]);

  return (
    <iframe
      ref={frame}
      onLoad={handleLoad}
      className="size-full"
      src={initialSrc.current}
      title="Shot replay"
      allow="autoplay; encrypted-media; picture-in-picture"
      allowFullScreen
      tabIndex={shot ? 0 : -1}
    />
  );
}

export function ShotVod({ code, sets, children }: {
  code: string; sets: AnalysedSet[]; children: React.ReactNode;
}) {
  const [shots, setShots] = useState<Shot[]>([]);
  const [selected, setSelected] = useState<Shot | null>(null);
  const active = true;
  const replayRequest = useRef<Promise<void> | null>(null);
  const autoOpened = useRef(false);
  const lastTrigger = useRef<HTMLButtonElement | null>(null);
  const closeButton = useRef<HTMLButtonElement | null>(null);
  const wasOpen = useRef(false);

  useEffect(() => {
    warmYouTube();
  }, []);

  const loadReplay = useCallback(() => {
    warmYouTube();
    if (replayRequest.current) return replayRequest.current;
    replayRequest.current = fetch(`/api/replays/${code}?compact=1`, { cache: "no-cache" })
      .then((response) => {
        if (!response.ok) throw new Error(`Replay HTTP ${response.status}`);
        return response.json();
      })
      .then((value) => {
        const checked = value && checkedReplay(value, code, sets);
        if (!checked?.shots.length) {
          replayRequest.current = null;
          return;
        }
        setShots(checked.shots);
        if (!autoOpened.current && window.location.hash === "#replay") {
          autoOpened.current = true;
          setSelected(checked.shots[0]);
        }
      })
      .catch(() => {
        replayRequest.current = null;
      });
    return replayRequest.current;
  }, [code, sets]);

  useEffect(() => {
    const timer = window.setTimeout(() => { void loadReplay(); }, 120);
    return () => window.clearTimeout(timer);
  }, [active, loadReplay]);

  const select = useCallback((shot: Shot, trigger?: HTMLButtonElement | null) => {
    if (trigger) lastTrigger.current = trigger;
    setSelected(shot);
  }, []);

  const close = useCallback(() => setSelected(null), []);

  useEffect(() => {
    if (selected) {
      wasOpen.current = true;
      closeButton.current?.focus();
    } else if (wasOpen.current) {
      wasOpen.current = false;
      lastTrigger.current?.focus();
    }
  }, [selected]);

  const firstByTurn = useMemo(() => {
    const map = new Map<string, Shot>();
    for (const shot of shots) {
      const key = turnKey(shot.set, shot.inning, shot.player);
      if (!map.has(key)) map.set(key, shot);
    }
    return map;
  }, [shots]);

  const selectedIndex = selected ? shots.indexOf(selected) : -1;
  const previous = selectedIndex > 0 ? shots[selectedIndex - 1] : null;
  const next = selectedIndex >= 0 && selectedIndex < shots.length - 1 ? shots[selectedIndex + 1] : null;

  useEffect(() => {
    if (!selected) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "ArrowLeft" && previous) setSelected(previous);
      if (event.key === "ArrowRight" && next) setSelected(next);
      if (event.key === "Escape") close();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [selected, previous, next, close]);

  const value = useMemo(() => ({ active, firstByTurn, select }), [active, firstByTurn, select]);
  const warmShot = selected ?? shots[0] ?? null;

  return (
    <ReplayShots.Provider value={value}>
      <section aria-label="Match history with video links">{children}</section>

      {warmShot && (
        <div
          aria-hidden={!selected}
          onClick={(event) => {
            if (event.target === event.currentTarget) close();
          }}
          className={
            selected
              ? "fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-[2px]"
              : "pointer-events-none invisible fixed inset-0 -z-50 flex items-center justify-center p-4 opacity-0"
          }
          role={selected ? "dialog" : undefined}
          aria-modal={selected ? "true" : undefined}
          aria-label="Shot replay"
        >
          <div className="w-full max-w-3xl overflow-hidden rounded-2xl border border-white/10 bg-card shadow-2xl">
            <div className="flex items-center justify-between gap-3 border-b border-border px-4 py-2.5">
              <p className="min-w-0 truncate text-xs font-medium text-foreground">
                {selected ? `Set ${selected.set} · Inning ${selected.inning} · Shot ${selected.shot}` : "Shot replay"}
              </p>
              <button
                ref={closeButton}
                type="button"
                onClick={close}
                tabIndex={selected ? 0 : -1}
                className="cursor-pointer rounded-md px-2 py-0.5 text-lg leading-none text-muted-foreground transition hover:bg-secondary hover:text-foreground"
                aria-label="Close replay"
              >
                ×
              </button>
            </div>
            <div className="aspect-video bg-black">
              <YouTubeShotPlayer initialShot={warmShot} shot={selected} />
            </div>
            <div className="flex items-center justify-between gap-3 border-t border-border px-3 py-2">
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  disabled={!previous}
                  onClick={() => previous && setSelected(previous)}
                  tabIndex={selected ? 0 : -1}
                  className="inline-flex size-8 cursor-pointer items-center justify-center rounded-md text-muted-foreground transition hover:bg-secondary hover:text-foreground disabled:cursor-not-allowed disabled:opacity-35"
                  aria-label="Previous shot"
                >
                  <ChevronLeft size={16} />
                </button>
                <button
                  type="button"
                  disabled={!next}
                  onClick={() => next && setSelected(next)}
                  tabIndex={selected ? 0 : -1}
                  className="inline-flex size-8 cursor-pointer items-center justify-center rounded-md text-muted-foreground transition hover:bg-secondary hover:text-foreground disabled:cursor-not-allowed disabled:opacity-35"
                  aria-label="Next shot"
                >
                  <ChevronRight size={16} />
                </button>
                <span className="ml-1 hidden text-[11px] text-muted-foreground sm:inline">← →</span>
              </div>
              {selected && (
                <a
                  href={shotVideoUrls(selected).watch}
                  target="_blank"
                  rel="noreferrer"
                  className="text-xs font-medium text-muted-foreground transition hover:text-foreground"
                >
                  Open YouTube ↗
                </a>
              )}
            </div>
          </div>
        </div>
      )}
    </ReplayShots.Provider>
  );
}

export default ShotVod;



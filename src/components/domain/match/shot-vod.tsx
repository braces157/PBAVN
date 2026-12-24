"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { preconnect } from "react-dom";
import { ChevronLeft, ChevronRight, Play } from "lucide-react";
import type { AnalysedSet } from "@/lib/match";
import { checkedReplay, shotVideoUrls, type Shot } from "@/lib/replay";
import { Dialog, DialogClose, DialogContent, DialogTitle } from "@/components/ui/dialog";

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

export function useHasReplays() {
  return useContext(ReplayShots).firstByTurn.size > 0;
}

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
      className="-my-1 inline-flex min-h-8 cursor-pointer items-center gap-1 rounded-md px-1 text-left transition hover:bg-[var(--pba)]/15 focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--pba)]"
      aria-label={`Watch inning ${inning} replay`}
      title={`Play inning ${inning} replay`}
    >
      <Play className="size-3 shrink-0 fill-current text-[var(--pba)]" aria-hidden="true" />
      {children}
    </button>
  );
}

function YouTubeShotPlayer({ shot }: { shot: Shot }) {
  const frame = useRef<HTMLIFrameElement>(null);
  const ready = useRef(false);
  const loadedVideo = useRef(shot.video);
  const pending = useRef<{ video: string; start: number } | null>(null);
  const lastCommandKey = useRef(`${shot.video}:${shot.time}`);
  const [initialSrc] = useState(() => {
    const start = Math.max(0, shot.time - 2);
    const origin = encodeURIComponent(window.location.origin);
    return `${YT_ORIGIN}/embed/${shot.video}?start=${start}&autoplay=1&enablejsapi=1&playsinline=1&rel=0&iv_load_policy=3&origin=${origin}`;
  });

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
  }, [shot, playTarget]);

  return (
    <iframe
      ref={frame}
      onLoad={handleLoad}
      className="size-full"
      src={initialSrc}
      title="Shot replay"
      allow="autoplay; encrypted-media; picture-in-picture"
      allowFullScreen
    />
  );
}

export function ShotVod({ code, sets, children }: {
  code: string; sets: AnalysedSet[]; children: React.ReactNode;
}) {
  const [shots, setShots] = useState<Shot[]>([]);
  const [selected, setSelected] = useState<Shot | null>(null);
  const active = true;
  const replayRequest = useRef<{ code: string; promise: Promise<void> } | null>(null);
  const autoOpened = useRef(false);
  const lastTrigger = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    warmYouTube();
  }, []);

  const loadReplay = useCallback(() => {
    warmYouTube();
    if (replayRequest.current?.code === code) return replayRequest.current.promise;
    const promise = fetch(`/api/replays/${code}?compact=1`, { cache: "no-cache" })
      .then((response) => {
        if (!response.ok) throw new Error(`Replay HTTP ${response.status}`);
        return response.json();
      })
      .then((value) => {
        if (replayRequest.current?.promise !== promise) return;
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
        if (replayRequest.current?.promise === promise) replayRequest.current = null;
      });
    replayRequest.current = { code, promise };
    return promise;
  }, [code, sets]);

  useEffect(() => {
    const timer = window.setTimeout(() => { void loadReplay(); }, 120);
    return () => window.clearTimeout(timer);
  }, [active, loadReplay]);

  const select = useCallback((shot: Shot, trigger?: HTMLButtonElement | null) => {
    if (trigger) lastTrigger.current = trigger;
    setSelected(shot);
  }, []);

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

  const value = useMemo(() => ({ active, firstByTurn, select }), [active, firstByTurn, select]);

  return (
    <ReplayShots.Provider value={value}>
      <section aria-label="Match history with video links">{children}</section>

      <Dialog open={selected !== null} onOpenChange={(open) => { if (!open) setSelected(null); }}>
        <DialogContent
          aria-describedby={undefined}
          className="top-1/2 max-w-3xl -translate-y-1/2 rounded-2xl border-white/10 bg-card"
          onCloseAutoFocus={(event) => {
            if (lastTrigger.current?.isConnected) {
              event.preventDefault();
              lastTrigger.current.focus();
            }
            lastTrigger.current = null;
          }}
          onKeyDown={(event) => {
            if (!selected) return;
            const target = event.key === "ArrowLeft" ? previous : event.key === "ArrowRight" ? next : null;
            if (target) {
              event.preventDefault();
              setSelected(target);
            }
          }}
        >
          <div className="flex items-center justify-between gap-3 border-b border-border px-4 py-2.5">
            <DialogTitle className="min-w-0 truncate text-xs font-medium text-foreground">
              {selected ? `Set ${selected.set} · Inning ${selected.inning} · Shot ${selected.shot}` : "Shot replay"}
            </DialogTitle>
            <DialogClose
              className="cursor-pointer rounded-md px-2 py-0.5 text-lg leading-none text-muted-foreground transition hover:bg-secondary hover:text-foreground"
              aria-label="Close replay"
            >
              ×
            </DialogClose>
          </div>
          <div className="aspect-video min-h-0 bg-black">
            {/* Unmount immediately on close, even if YouTube cannot receive pause commands yet. */}
            {selected && <YouTubeShotPlayer shot={selected} />}
          </div>
          <div className="flex items-center justify-between gap-3 border-t border-border px-3 py-2">
            <div className="flex items-center gap-1">
              <button
                type="button"
                disabled={!previous}
                onClick={() => previous && setSelected(previous)}
                className="inline-flex size-8 cursor-pointer items-center justify-center rounded-md text-muted-foreground transition hover:bg-secondary hover:text-foreground disabled:cursor-not-allowed disabled:opacity-35"
                aria-label="Previous shot"
              >
                <ChevronLeft size={16} />
              </button>
              <button
                type="button"
                disabled={!next}
                onClick={() => next && setSelected(next)}
                className="inline-flex size-8 cursor-pointer items-center justify-center rounded-md text-muted-foreground transition hover:bg-secondary hover:text-foreground disabled:cursor-not-allowed disabled:opacity-35"
                aria-label="Next shot"
              >
                <ChevronRight size={16} />
              </button>
              <span className="ml-1 hidden text-[12px] text-muted-foreground sm:inline">← →</span>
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
        </DialogContent>
      </Dialog>
    </ReplayShots.Provider>
  );
}

export default ShotVod;

"use client";

import { useEffect, useId, useMemo, useState } from "react";
import { ChevronDown, ChevronLeft, ChevronRight, ExternalLink, PlayCircle } from "lucide-react";
import type { AnalysedSet } from "@/lib/match";
import { checkedReplay, isSetWinner, replayCoverage, type Replay, type Shot } from "@/lib/replay";
import { smoothReplay } from "@/lib/replay-motion";

const control = "min-h-9 min-w-0 rounded-lg border border-border bg-card px-2 text-xs font-medium disabled:opacity-40";
const colors = ["#ef941a", "#fffce4", "#e43142"];

function videoUrl(source: { video: string; time: number }) {
  return `https://www.youtube.com/watch?v=${source.video}&t=${Math.max(0, source.time - 2)}s`;
}

function Table({ frames: tracked, estimatedEndFrom, nextLayout, predictedFrames }: {
  frames: number[][];
} & Pick<Shot, "estimatedEndFrom" | "nextLayout" | "predictedFrames">) {
  const id = useId();
  const [showPrediction, setShowPrediction] = useState(true);
  const cut = tracked.at(-1)![0];
  const frames = useMemo(() => {
    const visible = smoothReplay(tracked, estimatedEndFrom);
    if (!showPrediction || !predictedFrames) return visible;
    const roll = smoothReplay([tracked.at(-1)!, ...predictedFrames]);
    return visible.concat(roll.slice(1));
  }, [tracked, estimatedEndFrom, predictedFrames, showPrediction]);
  const duration = frames.at(-1)![0];
  const [time, setTime] = useState(duration);
  const [playing, setPlaying] = useState(false);
  const [speed, setSpeed] = useState(1);
  const [paths, setPaths] = useState(true);
  const [showFinish, setShowFinish] = useState(false);

  useEffect(() => {
    if (!playing) return;
    let previous = performance.now();
    let request: number;
    function advance(now: number) {
      const elapsed = Math.max(0, now - previous) * speed;
      previous = now;
      setTime((value) => Math.min(duration, value + elapsed));
      request = requestAnimationFrame(advance);
    }
    request = requestAnimationFrame(advance);
    return () => cancelAnimationFrame(request);
  }, [playing, duration, speed]);
  useEffect(() => {
    if (time >= duration) setPlaying(false);
  }, [time, duration]);

  let i = 0;
  while (i + 1 < frames.length && frames[i + 1][0] <= time) i++;
  const a = frames[i];
  const b = frames[i + 1] ?? a;
  const fraction = b === a ? 0 : (time - a[0]) / (b[0] - a[0]);
  const at = (k: number) => showFinish && nextLayout ? nextLayout[k-1] : a[k] + fraction * (b[k] - a[k]);

  return (
    <>
      <svg viewBox="-36 -36 1072 572" className="w-full rounded-lg" role="img" aria-label="Estimated ball positions on the table">
        <defs>
          <radialGradient id={id}><stop stopColor="#338fc3" /><stop offset="1" stopColor="#1b73a7" /></radialGradient>
          {colors.map((color, n) => (
            <radialGradient key={color} id={id + n} cx=".33" cy=".28" r=".75">
              <stop stopColor="white" /><stop offset=".32" stopColor={color} /><stop offset=".8" stopColor={color} />
              <stop offset="1" stopColor={["#ad5306", "#bebba8", "#8b1023"][n]} />
            </radialGradient>
          ))}
        </defs>
        <rect x="-36" y="-36" width="1072" height="572" fill="#192e42" />
        <rect x="-16" y="-16" width="1032" height="532" rx="4" fill="#155c87" />
        <rect width="1000" height="500" stroke="#104771" strokeWidth="3" fill={`url(#${id})`} />
        {[-26, 526].map(y => Array.from({ length: 9 }, (_, n) => <circle key={n} cx={125*n} cy={y} r="2.5" fill="#b6cddd" />))}
        {[-26, 1026].map(x => [125,250,375].map(y => <circle key={y} cx={x} cy={y} r="2.5" fill="#b6cddd" />))}
        {paths && !showFinish && colors.map((color, n) => {
          const k = 2 * n + 1;
          const point = (f: number[]) => f[k].toFixed(2) + "," + f[k+1].toFixed(2);
          const current = at(k) + "," + at(k+1);
          const points = frames.slice(0, Math.min(i + 1, tracked.length)).map(point);
          if (time <= cut) points.push(current);
          return <g key={color} stroke={color} strokeWidth="2.6" strokeLinejoin="round" fill="none">
            <polyline points={points.join(" ")} />
            {time > cut && <polyline strokeDasharray="7 5"
              points={[...frames.slice(tracked.length - 1, i + 1).map(point), current].join(" ")} />}
          </g>;
        })}
        {colors.map((color, n) => <circle key={color} cx={at(2*n+1)} cy={at(2*n+2)} r="10.8" fill={`url(#${id + n})`} />)}
      </svg>
      {nextLayout && <div className="flex flex-wrap items-center gap-2 text-xs">
        {predictedFrames && !showFinish && <label className="flex items-center gap-1">
          <input type="checkbox" checked={showPrediction} onChange={e => {
            setPlaying(false);
            setShowPrediction(e.target.checked);
            if (time >= cut) setTime(e.target.checked ? predictedFrames.at(-1)![0] : cut);
          }} />Show predicted finish
        </label>}
        <button type="button" className={control} aria-pressed={showFinish} onClick={() => {
          setPlaying(false);
          setShowFinish(!showFinish);
        }}>{showFinish ? "Back to replay" : "Show final positions"}</button>
        {showFinish && <span>From the start of the next shot. The missing movement is unknown.</span>}
      </div>}
      {!showFinish && <div className="flex flex-wrap items-center gap-2">
        <button type="button" className={control + " w-16"} onClick={() => {
          if (time >= duration) setTime(0);
          setPlaying(!playing);
        }}>{playing ? "Pause" : time >= duration ? "Replay" : "Play"}</button>
        <input className="w-16 min-w-12 flex-1 accent-[var(--pba)]" aria-label="Shot time" type="range" min={0} max={duration}
          value={Math.round(time)} onChange={e => { setPlaying(false); setTime(Number(e.target.value)); }} />
        <span className="text-xs tabular-nums">{(time/1000).toFixed(1)}s</span>
        {time > cut && <span className="text-xs font-medium">Predicted roll</span>}
        {estimatedEndFrom !== undefined && time > estimatedEndFrom &&
          <span className="text-xs font-medium">Estimated roll</span>}
        <select aria-label="Replay speed" className={control} value={speed} onChange={e => setSpeed(Number(e.target.value))}>
          {[0.25,0.5,1,2].map(v => <option key={v} value={v}>{v}×</option>)}
        </select>
        <label className="flex items-center gap-1 text-xs"><input type="checkbox" checked={paths} onChange={e => setPaths(e.target.checked)} />Paths</label>
      </div>}
    </>
  );
}

function ShotList({ shots, sets }: { shots: Shot[]; sets: AnalysedSet[] }) {
  const [index, setIndex] = useState(() => Math.max(0, shots.findIndex(s => s.frames || s.partialFrames)));
  const shot = shots[index] ?? shots[0];
  const coverage = replayCoverage(shots, sets);
  const frames = shot.frames ?? shot.partialFrames;
  const partialCount = shots.filter(s => s.partialFrames && !s.predictedFrames).length;
  const predictedCount = shots.filter(s => s.predictedFrames).length;
  const estimatedCount = shots.filter(s => s.estimatedEndFrom !== undefined || s.nearRest).length;
  const current = sets.find(s => s.setNo === shot.set)!;
  const name = (s: Shot) => current.sides[s.player].name;
  const label = (s: Shot) => {
    if (s.predictedFrames) return " · Predicted finish";
    if (s.partialFrames && isSetWinner(s, current)) return " · Set winner (to cut)";
    if (s.partialFrames) return " · Partial";
    if (!s.frames) return " · Video only";
    if (s.estimatedEndFrom !== undefined || s.nearRest) return " · Estimated finish";
    return "";
  };
  const options = (field: "set" | "inning") =>
    [...new Set(shots.filter(s => field === "set" || s.set === shot.set).map(s => s[field]))];
  return (
    <div className="space-y-3">
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-[1fr_1fr_2fr]">
        <select aria-label="Replay set" className={control} value={shot.set}
          onChange={e => setIndex(shots.findIndex(s => s.set === Number(e.target.value)))}>
          {options("set").map(n => <option key={n} value={n}>Set {n}</option>)}
        </select>
        <select aria-label="Replay inning" className={control} value={shot.inning}
          onChange={e => setIndex(shots.findIndex(s => s.set === shot.set && s.inning === Number(e.target.value)))}>
          {options("inning").map(n => <option key={n} value={n}>Inning {n}</option>)}
        </select>
        <select aria-label="Replay shot" className={control + " col-span-2 sm:col-span-1"} value={index} onChange={e => setIndex(Number(e.target.value))}>
          {shots.map((s, i) => s.set === shot.set && s.inning === shot.inning &&
            <option key={i} value={i}>{name(s)} · Shot {s.shot}{label(s)}</option>)}
        </select>
      </div>
      <div className="flex flex-wrap items-center gap-2 text-xs">
        <button type="button" aria-label="Previous shot" className={control} disabled={index === 0} onClick={() => setIndex(index - 1)}><ChevronLeft size={16} /></button>
        <button type="button" aria-label="Next shot" className={control} disabled={index === shots.length - 1} onClick={() => setIndex(index + 1)}><ChevronRight size={16} /></button>
        <span className="font-mono font-semibold">{shot.before.join("–")} → {shot.after.join("–")}</span>
        <a className="ml-auto inline-flex items-center gap-1 font-medium hover:underline" href={videoUrl(shot)} target="_blank" rel="noopener noreferrer">
          Watch original <ExternalLink size={13} />
        </a>
      </div>
      {shot.partialFrames && <p className="text-sm font-medium">{shot.predictedFrames
        ? `Tracking stops at ${(shot.partialFrames.at(-1)![0] / 1000).toFixed(1)}s. Dashed lines show a possible route to the next shot’s starting positions. Rebounds and timing are predictions.`
        : isSetWinner(shot, current)
        ? `${name(shot)} wins Set ${shot.set}. The replay stops at the last tracked positions (${(shot.partialFrames.at(-1)![0] / 1000).toFixed(2)}s).`
        : "Partial replay. Tracking ends before the balls stop."}</p>}
      {shot.nearRest && <p className="text-sm font-medium">Estimated finish. The balls were nearly still at the cut. The replay ends at their last visible positions.</p>}
      {frames && shot.estimatedEndFrom !== undefined && <p className="text-sm font-medium">
        The final {((frames.at(-1)![0] - shot.estimatedEndFrom) / 1000).toFixed(1)}s are estimated from the last visible movement and the next shot’s starting positions.
      </p>}
      {frames ? <Table key={index} frames={frames} estimatedEndFrom={shot.estimatedEndFrom} nextLayout={shot.nextLayout} predictedFrames={shot.predictedFrames} /> : null}
      <p className="text-xs text-muted-foreground">
        {frames ? (shot.multiView ? "Estimated from multiple camera angles." : "Estimated from video.")
          + (shot.carriedBall ? ` The hidden ${shot.carriedBall} ball's position comes from the previous shot and matches three frames after it reappears.` : "")
          + (shot.interpolated ? " Short gaps are interpolated." : "")
          + (shot.endConfirmed ? " End positions checked against the next shot." : "")
          : "Video only. The tracker couldn't reliably reconstruct this shot."}
        {" "}{coverage ? `${coverage.playableInnings}/${coverage.innings} innings with every shot playable · ${coverage.playableShots}/${coverage.attempts} playable shots · ${coverage.animated} complete`
          : `${shots.filter(s => s.frames).length} complete shots`}{estimatedCount > 0 && ` (including ${estimatedCount} estimated finishes)`}{predictedCount > 0 && ` · ${predictedCount} predicted finishes`}{partialCount > 0 && ` · ${partialCount} partial`} · {shots.length} shots linked to the scorecard.
      </p>
    </div>
  );
}

function ReplayBody({ code, sets }: { code: string; sets: AnalysedSet[] }) {
  const [data, setData] = useState<Replay | null | undefined>();
  useEffect(() => {
    const controller = new AbortController();
    fetch("/api/replays/" + code, { signal: controller.signal })
      .then(response => response.ok ? response.json() : null)
      .then(value => { if (!controller.signal.aborted) setData(checkedReplay(value, code, sets)); })
      .catch(() => { if (!controller.signal.aborted) setData(null); });
    return () => controller.abort();
  }, [code, sets]);
  if (!data) return <p role="status" className="text-sm">{data === undefined ? "Loading shots…" : "Replay unavailable for this scorecard."}</p>;
  return <>
    {data.shots.length > 0 && <ShotList shots={data.shots} sets={sets} />}
    {data.shootout && <a className="mt-3 inline-flex items-center gap-1 text-xs hover:underline" target="_blank" rel="noopener noreferrer" href={videoUrl(data.shootout)}>Watch shootout <ExternalLink size={13} /></a>}
  </>;
}

export function ShotReplays({ code, sets }: { code: string; sets: AnalysedSet[] }) {
  const [open, setOpen] = useState(false);
  useEffect(() => {
    if (window.location.hash === "#replays") setOpen(true);
  }, []);
  return (
    <section id="replays" className="scroll-mt-32 rounded-xl border border-border bg-card" aria-label="Shot replays">
      <button type="button" className="flex w-full items-center gap-2 px-4 py-3 text-sm font-semibold" aria-expanded={open} onClick={() => setOpen(!open)}>
        <PlayCircle size={18} /> Shot replays
        <ChevronDown size={16} className={"ml-auto " + (open ? "rotate-180" : "")} />
      </button>
      {open && <div className="border-t border-border p-3"><ReplayBody code={code} sets={sets} /></div>}
    </section>
  );
}

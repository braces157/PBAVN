import type { AnalysedSet } from "./match";

type Source = { video: string; time: number };
export type Shot = Source & {
  set: number;
  inning: number;
  player: 0 | 1;
  shot: number;
  run: number;
  twos: number;
  total: number;
  before: number[];
  after: number[];
  frames?: number[][];
  partialFrames?: number[][];
  predictedFrames?: number[][];
  nextLayout?: number[];
  interpolated?: boolean;
  multiView?: boolean;
  endConfirmed?: boolean;
  nearRest?: boolean;
  estimatedEndFrom?: number;
  carriedBall?: "yellow" | "white" | "red";
};
export type Replay = { shots: Shot[]; shootout?: Source };

export function isSetWinner(shot: Shot, set: AnalysedSet) {
  const side = set.sides[shot.player];
  return shot.set === set.setNo && set.winner === shot.player &&
    shot.inning === side.innings && shot.shot === shot.run &&
    shot.after[shot.player] === side.points && shot.before[shot.player] < side.points;
}

export function replayCoverage(shots: Shot[], sets: AnalysedSet[]) {
  const key = (s: Shot) => [s.set, s.inning, s.player, s.shot].join("/");
  const paths = new Set(shots.filter(s => s.frames).map(key));
  const playable = new Set(shots.filter(s => s.frames || s.partialFrames).map(key));
  let innings = 0, complete = 0, attempts = 0, playableInnings = 0, playableShots = 0;
  for (const set of sets) {
    if (set.gameType === "GP99") continue;
    if (!set.hasTurns || !set.innings) return null;
    for (let inning = 1; inning <= set.innings; inning++) {
      let covered = true, allPlayable = true;
      for (const side of set.sides) {
        if (inning > side.innings) continue;
        const turn = side.turns.find(t => t.inning === inning);
        if (!turn) return null;
        const won = side.won && inning === side.innings;
        const count = turn.onePoint + turn.twoPoint + Number(!won);
        attempts += count;
        for (let shot = 1; shot <= count; shot++) {
          const id = [set.setNo, inning, side.index, shot].join("/");
          if (!paths.has(id)) covered = false;
          if (playable.has(id)) playableShots++;
          else allPlayable = false;
        }
      }
      innings++;
      if (covered) complete++;
      if (allPlayable) playableInnings++;
    }
  }
  return { innings, complete, attempts, animated: paths.size, playableInnings, playableShots };
}

function sourceValid(source: Source) {
  return typeof source?.video === "string" && /^[\w-]{11}$/.test(source.video)
    && Number.isInteger(source.time) && source.time >= 0 && source.time < 86400;
}

function validFrames(frames: number[][]) {
  return Array.isArray(frames) && frames.length >= 36 && frames.length <= 310 &&
    frames.every((frame, i) => Array.isArray(frame) && frame.length === 7 &&
      frame.every((v, k) => Number.isInteger(v) && v >= 0 && v <= (k === 0 ? 21000 : k % 2 ? 1000 : 500)) &&
      (i ? frame[0] > frames[i - 1][0] && frame[0] - frames[i - 1][0] <= 135 : frame[0] === 0));
}

// An archived replay must still agree with the scorecard currently on screen.
export function checkedReplay(value: unknown, code: string, sets: AnalysedSet[]): Replay | null {
  if (!value || typeof value !== "object") return null;
  const data = value as Replay & { code: string; players: string[]; totals: number[][] };
  const normal = sets.filter((s) => s.gameType !== "GP99");
  if (data.code !== code || !normal.length || !Array.isArray(data.shots) ||
      !Array.isArray(data.players) || data.players.length !== 2 ||
      !Array.isArray(data.totals) || normal.length !== data.totals.length ||
      normal.some((set, i) => set.sides.length !== 2 || set.winner === null ||
        set.sides.some((side, k) => side.name !== data.players[k] || side.points !== data.totals[i]?.[k]))) return null;

  const shots = data.shots.filter((s) => {
    if (!sourceValid(s) || (s.player !== 0 && s.player !== 1) ||
        !Number.isInteger(s.shot) || s.shot < 1 || s.shot > s.run + 1) return false;
    const set = normal.find((item) => item.setNo === s.set);
    if (!set || !set.hasTurns) return false;
    const turns = set.sides[s.player].turns;
    const turn = turns.find((t) => t.inning === s.inning);
    if (!turn || turn.onePoint + turn.twoPoint !== s.run || turn.twoPoint !== s.twos || turn.total !== s.total) return false;
    if (![s.before, s.after].every((a) => Array.isArray(a) && a.length === 2 &&
        a.every((v, k) => Number.isInteger(v) && v >= 0 && v <= set.sides[k].points))) return false;
    const start = turns.find(t => t.inning === s.inning - 1)?.total ?? 0;
    const offset = s.before[s.player] - start;
    const prior = s.shot - 1;
    if (offset < prior || offset > prior + Math.min(prior, s.twos)) return false;
    if (s.shot >= s.run && s.after[s.player] !== turn.total) return false;
    const breaker = set.sides[0].broke !== set.sides[1].broke ? (set.sides[0].broke ? 0 : 1) : null;
    if (breaker !== null) {
      const oppInning = s.player === breaker ? s.inning - 1 : s.inning;
      const oppExpected = oppInning > 0
        ? set.sides[1 - s.player].turns.find(t => t.inning === oppInning)?.total
        : 0;
      if (oppExpected === undefined || s.before[1 - s.player] !== oppExpected || s.after[1 - s.player] !== oppExpected) {
        return false;
      }
    }
    const gain = s.after[s.player] - s.before[s.player];
    return s.before[1 - s.player] === s.after[1 - s.player] && s.after[s.player] <= turn.total &&
      (s.shot <= s.run ? gain === 1 || gain === 2 : gain === 0) &&
      (s.carriedBall === undefined || ["yellow", "white", "red"].includes(s.carriedBall)) &&
      (s.frames === undefined || validFrames(s.frames)) &&
      (s.nearRest === undefined || (s.nearRest === true && s.frames !== undefined &&
        !s.endConfirmed && s.estimatedEndFrom === undefined)) &&
      (s.nextLayout === undefined || (s.partialFrames !== undefined && Array.isArray(s.nextLayout) &&
        s.nextLayout.length === 6 && s.nextLayout.every((v, k) =>
          Number.isInteger(v) && v >= 0 && v <= (k % 2 ? 500 : 1000)))) &&
      (s.estimatedEndFrom === undefined || (s.frames !== undefined && !s.endConfirmed &&
        s.frames.slice(35, -1).some(frame => frame[0] === s.estimatedEndFrom))) &&
      (s.partialFrames === undefined || (s.frames === undefined && validFrames(s.partialFrames))) &&
      (s.predictedFrames === undefined || (s.partialFrames !== undefined && s.nextLayout !== undefined &&
        Array.isArray(s.predictedFrames) && s.predictedFrames.length > 0 &&
        s.partialFrames.length + s.predictedFrames.length <= 310 &&
        validFrames(s.partialFrames.concat(s.predictedFrames)) &&
        s.nextLayout.every((v, k) => s.predictedFrames!.at(-1)![k + 1] === v)));
  });
  const shootout = data.shootout && sourceValid(data.shootout) && sets.some(s => s.gameType === "GP99")
    ? data.shootout : undefined;
  return shots.length || shootout ? { shots, shootout } : null;
}

// Keep tracking coordinates out of the scorecard download.
export function vodIndex({ code, players, totals, shots }: {
  code: string; players: string[]; totals: number[][]; shots: Shot[];
}) {
  return {
    code, players, totals,
    shots: shots.map(({ video, time, set, inning, player, shot, run, twos, total, before, after }) =>
      ({ video, time, set, inning, player, shot, run, twos, total, before, after })),
  };
}

export function shotVideoUrls({ video, time }: Shot) {
  const start = Math.max(0, time - 2);
  return {
    embed: `https://www.youtube-nocookie.com/embed/${video}?start=${start}&autoplay=1&playsinline=1`,
    watch: `https://www.youtube.com/watch?v=${video}&t=${start}s`,
  };
}

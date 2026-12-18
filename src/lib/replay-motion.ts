// The archive uses a 1000 × 500 table, with a ball diameter of 21.6.
// Check the whole interval: fast balls can meet between two camera samples.
function nearContact(a: number[], b: number[], k: number, j: number) {
  const x = a[k] - a[j], y = a[k + 1] - a[j + 1];
  const dx = b[k] - b[j] - x, dy = b[k + 1] - b[j + 1] - y;
  const t = Math.max(0, Math.min(1, -(x * dx + y * dy) / (dx * dx + dy * dy || 1)));
  return (x + dx * t) ** 2 + (y + dy * t) ** 2 <= 26 ** 2;
}

// Reject a brief jump from rest only if the same position is confirmed on
// both sides and no other ball could have struck the resting ball.
function removeFlashes(frames: number[][], k: number, cut?: number) {
  // Skip the six-sample lead-in and the initial cue strike.
  for (let i = 7; i < frames.length - 4; i++) {
    const start = frames[i];
    const distance = (f: number[]) => Math.hypot(f[k] - start[k], f[k + 1] - start[k + 1]);
    if (distance(frames[i + 1]) < 22 || distance(frames[i - 1]) > 2 || distance(frames[i - 2]) > 2) continue;
    for (let end = i + 2; end <= i + 5 && end + 2 < frames.length; end++) {
      if (cut !== undefined && frames[end][0] >= cut) break;
      if (distance(frames[end]) > 2 || distance(frames[end + 1]) > 2 || distance(frames[end + 2]) > 2) continue;
      const stationary = frames.slice(i - 1, end + 1).map(f => {
        const copy = f.slice();
        copy[k] = start[k];
        copy[k + 1] = start[k + 1];
        return copy;
      });
      if (stationary.some((f, n) => n > 0 && [1, 3, 5].some(j =>
        j !== k && nearContact(stationary[n - 1], f, k, j)))) break;
      for (let n = i + 1; n < end; n++) {
        frames[n][k] = start[k];
        frames[n][k + 1] = start[k + 1];
      }
      break;
    }
  }
}

function isMotionBreak(a: number[], b: number[], c: number[], k: number) {
  const dx = b[k] - a[k], dy = b[k + 1] - a[k + 1];
  const ex = c[k] - b[k], ey = c[k + 1] - b[k + 1];
  // Keep glancing rebounds even when most of the motion is parallel to a rail.
  if ((b[k] < 45 || b[k] > 955) && dx * ex <= 0 && Math.abs(dx - ex) >= 2) return true;
  if ((b[k + 1] < 45 || b[k + 1] > 455) && dy * ey <= 0 && Math.abs(dy - ey) >= 2) return true;
  const incoming = Math.hypot(dx, dy), outgoing = Math.hypot(ex, ey);
  const slow = Math.min(incoming, outgoing), fast = Math.max(incoming, outgoing);
  if (slow < 3 && fast >= 4 * Math.max(1, slow)) return true;
  // A few pixels of centroid noise can look like a large angle at low speed.
  // Rail turns and nearby ball contacts are protected separately.
  return slow >= 2 && fast >= 10 && dx * ex + dy * ey < 0.85 * incoming * outgoing;
}

// Smooth only the display copy. Anchors stop the filter propagating across
// impacts, the cue strike, and the boundary between video and predicted rolls.
export function smoothReplay(source: number[][], cut?: number) {
  const frames = source.map(frame => frame.slice());
  const last = frames.length - 1;
  if (last < 2) return frames;
  for (const k of [1, 3, 5]) removeFlashes(frames, k, cut);
  const result = frames.map(frame => frame.slice());
  for (const k of [1, 3, 5]) {
    const fixed = frames.map((f, i) => i === 0 || i === last || f[0] === cut);
    for (let i = 0; i < last; i++) {
      for (const j of [1, 3, 5]) {
        if (j !== k && nearContact(frames[i], frames[i + 1], k, j)) {
          fixed[i] = fixed[i + 1] = true;
        }
      }
      if (i && isMotionBreak(frames[i - 1], frames[i], frames[i + 1], k)) fixed[i] = true;
    }

    // Collapse detector noise on the stationary lead-in and final hold.
    for (const step of [1, -1]) {
      const start = step === 1 ? 0 : last;
      const origin = frames[start];
      let i = start + step;
      while (!fixed[i] && Math.hypot(frames[i][k] - origin[k], frames[i][k + 1] - origin[k + 1]) <= 2) {
        i += step;
      }
      if (Math.abs(i - start) < 4) continue;
      for (let n = start + step; n !== i; n += step) {
        result[n][k] = origin[k];
        result[n][k + 1] = origin[k + 1];
        fixed[n] = true;
      }
    }

    // Repeated symmetric passes remove alternating long/short steps without
    // moving the clock. Weight by actual timestamps, including short rail samples.
    for (let pass = 0; pass < 5; pass++) {
      let x = result[0][k], y = result[0][k + 1];
      for (let i = 1; i < last; i++) {
        const a = result[i - 1], b = result[i], c = result[i + 1];
        const bx = b[k], by = b[k + 1];
        if (!fixed[i]) {
          const t = (b[0] - a[0]) / (c[0] - a[0]);
          const dx = (bx + x + t * (c[k] - x)) / 2 - frames[i][k];
          const dy = (by + y + t * (c[k + 1] - y)) / 2 - frames[i][k + 1];
          // Limit displacement to one ball radius even on malformed tracks.
          const scale = 10.8 / Math.max(10.8, Math.hypot(dx, dy));
          b[k] = frames[i][k] + scale * dx;
          b[k + 1] = frames[i][k + 1] + scale * dy;
        }
        x = bx;
        y = by;
      }
    }
  }
  return result;
}

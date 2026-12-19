"""Create the small, score-checked subset consumed by the Next.js app."""

import gzip
import json
import os
import re
from pathlib import Path

import numpy as np

ROOT = Path(__file__).resolve().parents[2]
APP_DATA = ROOT / "data" / "replays"


def same_layout(ending, beginning, tolerance=6):
    delta = np.asarray(ending)[1:] - np.asarray(beginning)[1:]
    return bool((np.linalg.norm(delta.reshape(3, 2), axis=1) <= tolerance).all())


def valid_motion(samples):
    if len(samples) < 36 or len(samples) > 310:
        return False
    frames = np.asarray(samples)
    if frames.ndim != 2 or frames.shape[1] != 7 or not np.isfinite(frames).all():
        return False
    if frames[0, 0] != 0 or frames[-1, 0] > 21000:
        return False
    dt = np.diff(frames[:, 0])
    points = frames[:, 1:].reshape(-1, 3, 2)
    if (
        (dt <= 0).any()
        or dt.max() > 135
        or (points < 0).any()
        or (points > [1000, 500]).any()
    ):
        return False
    # Check the start and motion separately from evidence of rest at the end.
    if any(
        (np.linalg.norm(points[:, i] - points[:, j], axis=1) < 13).any()
        for i, j in [(0, 1), (1, 2), (0, 2)]
    ):
        return False
    return bool(
        np.ptp(points[:5], axis=0).max() <= 6
        and np.linalg.norm(np.diff(points, axis=0), axis=2).max() <= 180
    )


def next_layout(shot, following):
    if (
        not following
        or shot["set"] != following["set"]
        or shot.get("video") != following.get("video")
        or not following["scoreMatch"]
        or not following["postMatch"]
        or shot["post"] != following["observed"][:2]
        or following["time"] <= shot["time"] + shot["frames"][-1][0] / 1000
        or "Check turn" in following["flags"]
        or "Ambiguous movement" in following["flags"]
        or following.get("carried")
        or len(following["frames"]) < 5
    ):
        return None
    upcoming = np.asarray(following["frames"][:5])
    if not valid_motion_start(upcoming):
        return None
    return upcoming


def valid_motion_start(frames):
    return (
        frames.shape == (5, 7)
        and np.isfinite(frames).all()
        and frames[0, 0] == 0
        and (np.diff(frames[:, 0]) > 0).all()
        and (np.diff(frames[:, 0]) <= 135).all()
        and (frames[:, 1:] >= 0).all()
        and (frames[:, 1:].reshape(-1, 2) <= [1000, 500]).all()
        and np.ptp(frames[:, 1:], axis=0).max() <= 4
    )


def path_ok(shot, following=None):
    cut = shot["flags"] == ["Cut or still moving"]
    if (shot["flags"] and not cut) or not valid_motion(shot["frames"]):
        return False
    frames = np.asarray(shot["frames"])
    points = frames[:, 1:].reshape(-1, 3, 2)
    if cut:
        # A TV cut can shorten the rest window. Require the same three
        # positions on both sides of the edit. Never add synthetic frames.
        upcoming = next_layout(shot, following)
        if (
            upcoming is None
            or not same_layout(frames[-1], upcoming[0], 4)
            or np.ptp(points[-5:], axis=0).max() > 4
        ):
            return False
    return cut or np.ptp(points[-14:], axis=0).max() <= 6


# Measured on clear TV rolls in the normalized 1000 x 500 playing area.
# The median deceleration is about 15 table units per second squared.
DRAG = 15.0
RAIL = np.array([989.0, 489.0])


def incoming(tail, ball, *, refined=False):
    """Fit the final uninterrupted leg. Shorten it after a visible rebound."""
    for n in (10, 6):
        xy = tail[-n:, 1 + 2 * ball : 3 + 2 * ball]
        t = (tail[-n:, 0] - tail[-1, 0]) / 1000
        if t[0] > -0.28:
            continue
        centered = t - t.mean()
        velocity = centered @ xy / (centered @ centered)
        if refined:
            # Crossfades can bias the last centroid. Estimate the slope
            # from all frame pairs so one sample cannot dominate the fit.
            left, right = np.triu_indices(n, 1)
            velocity = np.median(
                (xy[right] - xy[left]) / (t[right] - t[left])[:, None], axis=0
            )
        residual = xy - xy.mean(axis=0) - centered[:, None] * velocity
        # The video cadence sometimes shifts one source frame. Allow that
        # timing error along the path, never across it.
        speed = np.linalg.norm(velocity)
        error = np.linalg.norm(residual, axis=1).max()
        if error <= 4 or (
            speed > 0
            and error <= 1 + speed / 30
            and abs(residual @ np.array([-velocity[1], velocity[0]]) / speed).max() < 3
        ):
            return velocity, -t.mean()
    return None


def roll_legs(start, target, fit, *, predict=False):
    """Return (end, duration, final speed) per leg, or reject a doubtful path."""
    if fit is None:
        return None
    velocity, lag = fit
    speed = np.linalg.norm(velocity)
    delta = target - start
    distance = np.linalg.norm(delta)
    if distance <= 4 and speed <= 15:
        return []
    if distance == 0 or speed < 4:
        return None
    if (np.minimum(start, target) < 8).any() or (
        np.maximum(start, target) > RAIL + 3
    ).any():
        return None
    direction = velocity / speed
    forward = direction @ delta
    lateral = np.linalg.norm(delta - forward * direction)
    # Account for the lag between the velocity fit's midpoint and the cut.
    # v_fit = sqrt(2*a*distance) + a*lag for a ball rolling to rest.
    projected = speed * forward / distance
    expected_speed = np.sqrt(2 * DRAG * distance) + lag * DRAG
    if forward >= 0.8 * distance and lateral <= 6 + 0.055 * distance:
        duration = (
            distance + np.sqrt(distance**2 + 2 * distance * projected * lag)
        ) / projected
        drag = 2 * distance / duration**2
        if (
            abs(projected - expected_speed) <= 7 + 0.02 * speed and 9 <= drag <= 23
        ) or (speed <= 36 and 5 <= drag <= 32):
            return [(target, duration, 0.0)]

    # A single rebound is possible only at the FIRST cushion reached by
    # the observed heading, with plausible reflection and energy loss.
    bounds = np.where(direction > 0, RAIL, 11.0)
    travel = np.divide(
        bounds - start,
        direction,
        out=np.full(2, np.inf),
        where=np.abs(direction) > 1e-6,
    )
    axis = int(travel.argmin())
    before = travel[axis]
    launch = speed - DRAG * lag
    remaining = launch**2 - 2 * DRAG * before
    if before <= 0 or launch <= 0 or remaining <= 0:
        return None
    hit = start + before * direction
    if min(hit[1 - axis] - 11, RAIL[1 - axis] - hit[1 - axis]) < 12:
        return None
    outgoing = target - hit
    after = np.linalg.norm(outgoing)
    reflected = direction.copy()
    reflected[axis] *= -1
    impact = np.sqrt(remaining)
    if predict:
        route = predicted_rebound(hit, reflected, impact, target)
        if route:
            return [(hit, 2 * before / (launch + impact), impact), *route]
        return None
    if (
        after < 4
        or outgoing[axis] * direction[axis] >= 0
        or reflected @ outgoing < 0.975 * after
    ):
        return None
    rebound = np.sqrt(2 * DRAG * after)
    # A glancing hit retains much of the along-rail speed. A large loss
    # suggests an unobserved second rebound, especially near a corner.
    tangent = 1 - axis
    along = direction[tangent] * impact
    outgoing_along = outgoing[tangent] * rebound / after
    if (
        not 0.5 <= rebound / impact <= 0.88
        or abs(direction[axis]) < 0.35
        or abs(outgoing_along - along) > 7 + 0.39 * abs(along)
        or (abs(direction[axis]) < 0.72 and rebound / impact < 0.65)
    ):
        return None
    # Mirror the target across each remaining rail. If a second bounce
    # could plausibly reach it too, the endpoint does not determine a path.
    for k in (0, 1):
        rail = RAIL[k] if reflected[k] > 0 else 11.0
        alternate = outgoing.copy()
        alternate[k] = 2 * (rail - hit[k]) - outgoing[k]
        length = np.linalg.norm(alternate)
        if abs(alternate[k]) < 1 or reflected @ alternate < 0.94 * length:
            continue
        fraction = (rail - hit[k]) / alternate[k]
        if not 0 < fraction < 1:
            continue
        required = 2 * DRAG * length * (fraction + (1 - fraction) / 0.75**2)
        if required <= (0.88 * impact) ** 2:
            return None
    return [
        (hit, 2 * before / (launch + impact), impact),
        (target, 2 * after / rebound, 0.0),
    ]


def predicted_rebound(hit, reflected, impact, target):
    """Choose one plausible route for display only. Other routes may fit."""
    if (target < 11).any() or (target > RAIL).any():
        return None
    best, route = np.inf, None
    # Try a direct roll from the first cushion, then unfold the table
    # across each possible second cushion to find its contact point.
    for axis in (None, 0, 1):
        delta = target - hit
        fraction = 1.0
        if axis is not None:
            rail = RAIL[axis] if reflected[axis] > 0 else 11.0
            delta[axis] = 2 * (rail - hit[axis]) - delta[axis]
            if abs(delta[axis]) < 1:
                continue
            fraction = (rail - hit[axis]) / delta[axis]
            if not 0 < fraction < 1:
                continue
            contact = hit + fraction * delta
            other = 1 - axis
            if not 23 <= contact[other] <= RAIL[other] - 12:
                continue
        distance = np.linalg.norm(delta)
        first, last = fraction * distance, (1 - fraction) * distance
        if first < 4 or (axis is not None and last < 4):
            continue
        cosine = reflected @ delta / distance
        if cosine < 0.96:
            continue
        # Solve for a common speed retention r at each cushion. With
        # x = r², impact² x² = 2 drag (first x + last).
        a = DRAG * first
        retention = np.sqrt(a + np.sqrt(a * a + 2 * DRAG * last * impact**2)) / impact
        if not 0.5 <= retention <= 0.9:
            continue
        # Prefer a smaller change of heading and ordinary cushion loss.
        cost = 2 * (1 - cosine) + (retention - 0.75) ** 2
        if cost >= best:
            continue
        best = cost
        rebound = impact * retention
        if axis is None:
            route = [(target, 2 * first / rebound, 0.0)]
        else:
            exit_speed = np.sqrt(2 * DRAG * last)
            arrival = exit_speed / retention
            route = [
                (contact, 2 * first / (rebound + arrival), arrival),
                (target, 2 * last / exit_speed, 0.0),
            ]
    return route


def precise_tail(shot):
    """Return independent subpixel observations in the source frame clock."""
    if "endCenters" not in shot or len(shot["frames"]) < 10:
        return None
    tail = np.asarray(shot["frames"][-10:], dtype=float)
    centers = np.asarray(shot["endCenters"], dtype=float)
    if (
        centers.shape != (10, 6)
        or not np.isfinite(centers).all()
        or (centers < 0).any()
        or np.abs(centers - tail[:, 1:]).max() > 5
    ):
        return None
    tail[:, 1:] = centers
    return tail


def near_rest(shot):
    """Require subpixel stability plus a stopping distance below detector noise."""
    tail = precise_tail(shot)
    if (
        tail is None
        or shot["flags"] != ["Cut or still moving"]
        or not valid_motion(shot["frames"])
    ):
        return False
    xy = tail[-6:, 1:]
    time = tail[-6:, 0] / 1000
    if (
        time[-1] - time[0] < 0.30
        or np.ptp(xy, axis=0).max() > 1.5
        or len(np.unique(xy, axis=0)) < 3
    ):
        return False
    t = time - time.mean()
    velocity = (t @ xy / (t @ t)).reshape(3, 2)
    # At the low end of the observed deceleration range, the estimated
    # remaining travel must still be below one table unit.
    return bool((np.sum(velocity**2, axis=1) / (2 * 9) <= 1).all())


def estimate_finish(shot, following, *, refined=False, predict=False):
    """Fit all three paths to the next observed layout without changing the video samples."""
    if shot["flags"] != ["Cut or still moving"] or not valid_motion(shot["frames"]):
        return None
    upcoming = next_layout(shot, following)
    if upcoming is None:
        return None
    tail = (
        precise_tail(shot) if refined or predict else np.asarray(shot["frames"][-10:])
    )
    if tail is None:
        return None
    roll_start = np.asarray(shot["frames"][-1][1:], dtype=float).reshape(3, 2)
    start = roll_start if predict else tail[-1, 1:].reshape(3, 2)
    targets = np.median(upcoming[:, 1:], axis=0).reshape(3, 2)
    paths = [
        roll_legs(
            start[b],
            targets[b],
            incoming(tail, b, refined=refined or predict),
            predict=predict,
        )
        for b in range(3)
    ]
    if any(path is None for path in paths) or not any(paths):
        return None
    duration = max(sum(leg[1] for leg in path) for path in paths)
    # Include each rail contact in the playback clock. Otherwise the renderer
    # would join the neighboring frames by cutting the corner of a bounce.
    contacts = [
        round(t * 1000)
        for path in paths
        for t in np.cumsum([leg[1] for leg in path[:-1]])
    ]
    end_ms = round(duration * 1000)
    if (
        tail[-1, 0] + end_ms > 21000
        or shot["time"] + (tail[-1, 0] + end_ms) / 1000 >= following["time"]
    ):
        return None
    stamps = np.unique(np.r_[np.arange(0, end_ms, 67), contacts, end_ms]).astype(int)
    if len(shot["frames"]) + len(stamps) - 1 > 310:
        return None
    # Join the fitted motion to the last rendered sample, avoiding a jump
    # between the subpixel measurements and the displayed path.
    roll = np.tile(roll_start, (len(stamps), 1, 1))
    for ball, path in enumerate(paths):
        if predict and not path and not np.array_equal(roll_start[ball], targets[ball]):
            # Ease out sub-detector differences for an otherwise still ball.
            path = [(targets[ball], min(duration, 0.6), 0.0)]
        t = 0.0
        origin = roll_start[ball]
        for dest, seconds, final_speed in path:
            if np.linalg.norm(dest - origin) < 1:
                return None
            mask = stamps >= round(t * 1000)
            fraction = np.clip((stamps[mask] / 1000 - t) / seconds, 0, 1)
            progress = fraction * (2 - fraction) - fraction * (
                1 - fraction
            ) * seconds * final_speed / np.linalg.norm(dest - origin)
            roll[mask, ball] = origin + progress[:, None] * (dest - origin)
            origin = dest
            t += seconds
    # Check closest approach between samples too. A collision would invalidate
    # the independent rolling model, even when the end layout looks plausible.
    for i, j in ((0, 1), (1, 2), (0, 2)):
        relative = roll[:, i] - roll[:, j]
        step = np.diff(relative, axis=0)
        fraction = np.clip(
            -(relative[:-1] * step).sum(axis=1)
            / np.maximum(1e-9, (step * step).sum(axis=1)),
            0,
            1,
        )
        if np.linalg.norm(relative[:-1] + fraction[:, None] * step, axis=1).min() < 26:
            return None
    suffix = np.column_stack((tail[-1, 0] + stamps[1:], roll[1:].reshape(-1, 6)))
    return shot["frames"] + np.rint(suffix).astype(int).tolist()


def visible_prefix(shot):
    # Keep the last samples only when all three independent centres agree.
    if "Cut or still moving" not in shot["flags"] or set(shot["flags"]) - {
        "Cut or still moving",
        "Tracking gap",
        "Position jump",
    }:
        return None
    frames = shot["frames"] if precise_tail(shot) is not None else shot["frames"][:-6]
    if len(frames) < 36:
        return None
    p = np.asarray(frames)[:, 1:].reshape(-1, 3, 2)
    bad = (p < 0).any(axis=(1, 2))
    bad[1:] |= (np.linalg.norm(np.diff(p, axis=0), axis=2) > 180).any(axis=1)
    if bad.any():
        frames = frames[: int(bad.argmax())]
    if not valid_motion(frames):
        return None
    # Require the correct cue ball to leave a stationary position.
    cue = p[:20, shot["cue"]]
    if np.linalg.norm(cue - cue[0], axis=1).max() < 24:
        return None
    return frames


def source(video, time):
    if not re.fullmatch(r"[a-zA-Z0-9_-]{11}", video) or not 0 <= time < 86400:
        raise ValueError("Invalid replay source")
    return {"video": video, "time": int(time)}


def select(result):
    valid = {
        (t["set"], t["inning"], t["player"]) for t in result["turns"] if t["scoreMatch"]
    }
    shots = []
    for i, s in enumerate(result["shots"]):
        if (
            (s["set"], s["inning"], s["player"]) not in valid
            or not s["scoreMatch"]
            or not s["postMatch"]
        ):
            continue
        if "Ambiguous movement" in s["flags"]:
            continue
        item = {k: s[k] for k in ("set", "inning", "player", "shot", "run", "twos")}
        item.update(source(s.get("video", result["video"]), s["time"]))
        item.update(
            before=s["observed"][:2], after=s["post"], total=s["after"][s["player"]]
        )
        following = None
        if result["profile"] == "tv" and i + 1 < len(result["shots"]):
            following = result["shots"][i + 1]
            if (
                following["set"],
                following["inning"],
                following["player"],
            ) not in valid or any(
                extra.get("video", result["video"]) == item["video"]
                and s["time"] < extra["time"] < following.get("time", 0)
                for extra in result["extra"]
            ):
                following = None
        if path_ok(s, following):
            item["frames"] = s["frames"]
            item["interpolated"] = bool(s["interpolated"])
            if s["flags"]:
                item["endConfirmed"] = True
            if s.get("recovered"):
                item["multiView"] = True
        elif following and (
            extended := estimate_finish(s, following)
            or estimate_finish(s, following, refined=True)
        ):
            item["frames"] = extended
            item["estimatedEndFrom"] = s["frames"][-1][0]
            item["interpolated"] = bool(s["interpolated"])
        elif (
            result["profile"] == "tv"
            and (
                i + 1 == len(result["shots"])
                or result["shots"][i + 1]["set"] != s["set"]
            )
            and near_rest(s)
        ):
            item["frames"] = s["frames"]
            item["nearRest"] = True
            item["interpolated"] = bool(s["interpolated"])
        elif result["profile"] == "tv" and (prefix := visible_prefix(s)):
            item["partialFrames"] = prefix
            item["interpolated"] = bool(s["interpolated"])
            layout = next_layout(s, following)
            if layout is not None:
                item["nextLayout"] = (
                    np.median(layout[:, 1:], axis=0).astype(int).tolist()
                )
                prediction = estimate_finish(s, following, predict=True)
                if prediction:
                    item["predictedFrames"] = prediction[len(prefix) :]
        if s.get("carried") and ("frames" in item or "partialFrames" in item):
            item["carriedBall"] = ("yellow", "white", "red")[s["carried"]["ball"]]
        shots.append(item)
    data = {
        "code": result["code"],
        "players": result["players"],
        "totals": result["totals"],
        "shots": shots,
    }
    if result.get("tourCode") and result.get("tourTitle"):
        data["tourCode"] = str(result["tourCode"])
        data["tourTitle"] = result["tourTitle"]
    if result.get("shootout"):
        shoot = result["shootout"]
        data["shootout"] = source(shoot["video"], shoot["start"])
    return data


def export(result, folder=APP_DATA):
    if not re.fullmatch(r"[0-9]{1,12}", result["code"]):
        raise ValueError("Invalid match ID")
    public = select(result)
    folder.mkdir(parents=True, exist_ok=True)
    path = folder / (result["code"] + ".json.gz")
    packed = gzip.compress(json.dumps(public, separators=(",", ":")).encode(), mtime=0)
    if not path.exists() or path.read_bytes() != packed:
        tmp = path.with_suffix(f".{os.getpid()}.tmp")
        tmp.write_bytes(packed)
        tmp.replace(path)
    return metrics(result, public)


def metrics(result, public):
    complete = {
        (s["set"], s["inning"], s["player"], s["shot"]): s["frames"]
        for s in public["shots"]
        if "frames" in s
    }
    innings = {}
    for s in result["shots"]:
        key = s["set"], s["inning"]
        innings.setdefault(key, []).append((*key, s["player"], s["shot"]) in complete)
    # Check adjacent official attempts only. Two exported clips may have
    # several unlinked attempts between them.
    discontinuities = 0
    for a, b in zip(result["shots"], result["shots"][1:]):
        if a["set"] != b["set"]:
            continue
        first, second = (
            complete.get((s["set"], s["inning"], s["player"], s["shot"]))
            for s in (a, b)
        )
        if first and second and not same_layout(first[-1], second[0], 10):
            discontinuities += 1
    paths = sum("frames" in s for s in public["shots"])
    return {
        "innings": len(innings),
        "completeInnings": sum(all(values) for values in innings.values()),
        "discontinuities": discontinuities,
        "complete": bool(innings)
        and not result["extra"]
        and not discontinuities
        and len(complete) == paths == len(result["shots"])
        and all(t["scoreMatch"] for t in result["turns"]),
        "attempts": len(result["shots"]),
        "linked": len(public["shots"]),
        "paths": paths,
        "estimatedEnds": sum(
            "estimatedEndFrom" in s or "nearRest" in s for s in public["shots"]
        ),
        "partial": sum("partialFrames" in s for s in public["shots"]),
        "turns": len(result["turns"]),
        "matched": sum(t["scoreMatch"] for t in result["turns"]),
        "extras": len(result["extra"]),
    }

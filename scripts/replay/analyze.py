"""Score reconciliation and trajectory extraction from cached Harim frames."""

from collections import Counter
from itertools import groupby, pairwise

import numpy as np
from overlay import read
from scan import TABLE
from views import clean, combine, straighten


def load(paths, profile):
    tracks, boards, times = [], [], []
    for path in paths:
        with np.load(path) as chunk:
            data = chunk["data"]
            if "live" in chunk:
                data = np.column_stack((data, chunk["live"]))
            elif profile == "tv" and "centers" in chunk:
                data = np.column_stack((data, chunk["centers"]))
            tracks.append(data)
            times.append(chunk["stamps"])
            boards.append(chunk["boards"])
    return np.vstack(tracks), np.concatenate(times), read(np.vstack(boards), profile)


def motion(track, profile, multiview=False):
    # A strike produces sustained motion, even when the cue hides the first frame.
    t = track[:, 0]
    p = track[:, 2:].reshape(-1, 3, 2)
    good = p[:, :, 0] >= 0
    d = np.linalg.norm(np.diff(p, axis=0), axis=2) / TABLE[profile][2]
    d[~(good[:-1] & good[1:]) | (d > 0.26)] = 0
    if len(d) < 15:
        return []
    moving = (d > 0.003).any(axis=1)
    live = track[:, 1] == 1
    dt = np.diff(t)
    quiet = (
        live[:-1]
        & live[1:]
        & (dt > 0)
        & (dt <= 0.1)
        & good[:-1].all(axis=1)
        & good[1:].all(axis=1)
        & ~moving
    )
    rest_len = 14
    rest_span = TABLE[profile][2] * 0.005
    settled = (
        np.convolve(quiet.astype(int), np.ones(rest_len - 1, dtype=int), mode="valid")
        == rest_len - 1
    )
    active = np.convolve(moving.astype(int), np.ones(12), mode="valid") >= 9
    hits = []
    for idx in np.flatnonzero(active):
        if idx < 4:
            continue
        if hits and t[idx] - t[hits[-1][0]] < 16:
            last = hits[-1][0]
            # Only allow a second strike inside the guard on the same uninterrupted
            # live view after a fully visible rest interval and stationary lead-in.
            can_split = (
                t[idx] - t[last] >= 8
                and idx >= 5
                and idx >= last + rest_len
                and live[last : idx + 1].all()
                and (dt[last : idx] > 0).all()
                and (dt[last : idx] <= 0.1).all()
                and good[idx - 5 : idx].all()
                and not moving[idx - 5 : idx].any()
                and any(
                    np.ptp(p[s : s + rest_len], axis=0).max() < rest_span
                    for s in np.flatnonzero(settled[last : idx - rest_len + 1]) + last
                )
            )
            if not can_split:
                continue
        noisy = np.count_nonzero(moving[max(0, idx - 35) : idx]) > 13
        # A sleeve or glove can obscure the cue ball. Look for a stationary
        # object ball starting to move while the other track is noisy.
        if noisy and not any(
            np.count_nonzero(d[idx - 4 : idx, b] > 0.003) == 0
            and np.count_nonzero(d[idx : idx + 12, b] > 0.005) >= 9
            and d[idx : idx + 12, b].sum() > 0.16
            for b in range(3)
        ):
            continue
        if np.count_nonzero(good[idx : idx + 12]) < 21:
            continue
        if d[idx : idx + 14].sum() < 0.12:
            continue
        if multiview:
            # Ball cleaning: the referee lifts and replaces a ball. Neither
            # motion has a complete layout before and sustained roll after.
            if (
                not good[max(0, idx - 22) : max(0, idx - 10)].all(axis=1).any()
                and (d[idx + 25 : idx + 55] > 0.003).any(axis=1).sum() < 8
            ):
                continue
            if (
                not good[idx + 40 : idx + 85].all(axis=1).any()
                and not ((d[idx + 40 : idx + 85] > 0.005).sum(axis=0) >= 25).any()
            ):
                continue
        j = idx + int(np.argmax(moving[idx : idx + 12]))
        recent = p[max(0, j - 6) : j + 1, :2]
        start = np.array(
            [
                np.median(b[b[:, 0] >= 0], axis=0) if np.any(b[:, 0] >= 0) else [-1, -1]
                for b in recent.transpose(1, 0, 2)
            ]
        )
        shifts = np.linalg.norm(p[j + 1 : j + 5, :2] - start, axis=2)
        shifts[~good[j + 1 : j + 5, :2]] = 0
        ball = int(np.argmax(shifts.sum(axis=0)))
        if profile == "tv":
            # A near-immediate collision can send an object ball farther
            # than the cue ball. Use the first clear departure from rest.
            departed = (shifts > TABLE[profile][2] * 0.03) & (start[:, 0] >= 0)
            for row in departed:
                if row.any():
                    if row.sum() == 1:
                        ball = int(row.argmax())
                    break
        hits.append((int(j), ball))
    return hits


def expected(card):
    result = []
    for s in card["sets"]:
        innings = max(p["innings"] for p in s["players"])
        if [row["inning"] for row in s["turns"]["rows"]] != list(range(1, innings + 1)):
            raise ValueError("Missing or duplicate official inning")
        first = s["turns"]["breaker"]
        if first is None:
            first = next(
                i for i, n in enumerate(s["turns"]["players"]) if "(First)" in n
            )
        if not result:
            white = card.get("white", first)
        totals = [0, 0]
        for row in s["turns"]["rows"]:
            for i in [first, 1 - first]:
                if row["inning"] > s["players"][i]["innings"]:
                    continue
                side = row["sides"][i]
                count = side["onePoint"] + side["twoPoint"]
                before = totals.copy()
                raw = totals[i] + count + side["twoPoint"]
                # A winning two-pointer may take the raw score one past the target.
                capped = (
                    s["players"][i]["won"]
                    and raw == side["total"] + 1
                    and side["twoPoint"]
                    and side["total"] == s["players"][i]["points"]
                )
                if raw != side["total"] and not capped:
                    raise ValueError("Conflicting turn totals")
                totals[i] = side["total"]
                won = s["players"][i]["won"] and totals[i] == s["players"][i]["points"]
                for k in range(count + int(not won)):
                    result.append(
                        {
                            "set": s["setNo"],
                            "inning": row["inning"],
                            "player": i,
                            "cue": int(i == white),
                            "shot": k + 1,
                            "run": count,
                            "twos": side["twoPoint"],
                            "before": before,
                            "after": totals.copy(),
                        }
                    )
        if totals != [p["points"] for p in s["players"]]:
            raise ValueError("Conflicting set totals")
    return result


def observe(track, times, boards, profile, starts, multiview=False):
    # Score belongs to the live feed. Table 7 replays the strike about ten seconds later.
    result = []
    for idx, ball in motion(track, profile, multiview):
        t = track[idx, 0]
        live = t - (10 if profile == "multi" else 0)
        if live < starts[0] - 8:
            continue
        window = boards[times.searchsorted(live - 5) : times.searchsorted(live + 1)]

        cols = [0, 1, 2] if profile == "multi" else [0, 1, 2, 3]
        complete = [
            tuple(map(int, row[cols]))
            for row in window
            if (row[cols] >= 0).all()
        ]
        if len(complete) >= 2:
            best = Counter(complete).most_common(1)[0][0]
        else:
            best = (None,) * len(cols)
        if profile == "multi":
            a, b, inning = best
            number = None
        else:
            a, b, inning, number = best
        if profile == "tv" and None in (a, b, inning, number):
            # TV graphics sometimes disappear just before the strike. Only
            # accept an adjacent stable read, and never use the expected score.
            prior = boards[times.searchsorted(live - 14) : times.searchsorted(live + 1)]
            for k in range(len(prior) - 1, 0, -1):
                if min(prior[k]) >= 0 and (prior[k] == prior[k - 1]).all():
                    a, b, inning, number = map(int, prior[k])
                    break
        if profile == "multi":
            number = int(np.searchsorted(starts, live + 6))
        result.append(
            {
                "frame": int(idx),
                "time": round(float(t), 2),
                "observed": [a, b, inning, number],
                "ball": ball,
            }
        )
    return result


def difference(e, o):
    a, b, inning, number = o["observed"]
    i = e["player"]
    values = [a, b]
    already = e["shot"] - 1
    min_extra = max(0, already - (e["run"] - e["twos"]))
    limits = [
        min(e["before"][i] + already + extra, e["after"][i])
        for extra in (min_extra, min(e["twos"], already))
    ]
    checks = [
        (number, e["set"]),
        (inning, e["inning"]),
        (values[1 - i], e["before"][1 - i]),
    ]
    wrong = sum(x is not None and x != y for x, y in checks)
    if values[i] is not None and not limits[0] <= values[i] <= limits[1]:
        wrong += 1
    return wrong, o["observed"].count(None)


def align(events, obs):
    # Sequence alignment permits both skipped shots and spurious detections.
    n, m = len(events), len(obs)
    cost = np.zeros((n + 1, m + 1))
    cost[:, 0] = np.arange(n + 1) * 2
    cost[0, :] = np.arange(m + 1) * 2
    back = np.zeros_like(cost, dtype=np.uint8)
    for i, e in enumerate(events, 1):
        for j, o in enumerate(obs, 1):
            errors, unknown = difference(e, o)
            penalty = errors * 1.65 + unknown * 0.47 + 0.55 * (e["cue"] != o["ball"])
            options = [
                cost[i - 1, j - 1] + penalty + 1e-6 * j,
                cost[i - 1, j] + 2,
                cost[i, j - 1] + 2,
            ]
            cost[i, j] = min(options)
            back[i, j] = options.index(cost[i, j])
    unused = []
    result = [None] * n
    while m and n:
        step = back[n, m]
        if step == 0:
            result[n - 1] = obs[m - 1]
        if step == 2:
            unused.append(obs[m - 1])
        if step != 2:
            n -= 1
        if step != 1:
            m -= 1
    return result, obs[:m] + unused[::-1]


def trace(track, idx, profile, recovered=None):
    """Retain observations up to rest or a cut. Never bridge a long gap."""
    w, h = TABLE[profile][2:]
    start = max(0, idx - 6)
    end = min(len(track), idx + 300)
    while start < idx and not track[start, 1]:
        start += 1
    cut = np.where(track[idx:end, 1] == 0)[0]
    if cut.size:
        end = idx + cut[0]
    a = track[start:end]
    points = a[:, 2:].reshape(-1, 3, 2).copy()
    warnings = []
    fills = np.zeros(len(points), dtype=int)
    for ball, path in enumerate(points.transpose(1, 0, 2)):
        bad = path[:, 0] < 0
        # Reject isolated false positives (gloves or sleeves) followed by recovery.
        for i in range(1, len(path) - 1):
            if bad[i] or bad[i - 1]:
                continue
            if np.linalg.norm(path[i] - path[i - 1]) > w * 0.18:
                bad[i] = True
        path[bad] = np.nan
        known = np.where(~bad)[0]
        for left, right in pairwise(known):
            straight = False
            if (
                right - left == 5
                and recovered is not None
                and recovered[start + left, ball]
                and left >= 2
                and right + 2 < len(path)
            ):
                # Four lost samples are safe only for a short unobstructed
                # leg bounded by consistent observed motion on both sides.
                delta = path[right] - path[left]
                near = np.delete(points[left : right + 1], ball, axis=1)
                straight = (
                    np.linalg.norm(delta) < 12
                    and (
                        np.minimum(path[[left, right]], [w, h] - path[[left, right]])
                        > 12
                    ).all()
                    and (near >= 0).all()
                    and (np.linalg.norm(near - path[left], axis=2) > 30).all()
                    and np.linalg.norm((path[left] - path[left - 2]) / 2 - delta / 5)
                    < 1.5
                    and np.linalg.norm((path[right + 2] - path[right]) / 2 - delta / 5)
                    < 1.5
                )
            if (1 < right - left <= 4 or straight) and np.linalg.norm(
                path[right] - path[left]
            ) < w * 0.17 * (right - left):
                path[left + 1 : right] = np.linspace(
                    path[left], path[right], right - left + 1
                )[1:-1]
                fills[left + 1 : right] += 1
    settled = False
    for j in range(35, len(points), 3):
        tail = points[j - 13 : j + 1]
        if np.isfinite(tail).all() and np.ptp(tail, axis=0).max() < w * 0.005:
            points = points[: j + 1]
            settled = True
            break
    if not settled:
        warnings.append("Cut or still moving")
        if profile == "tv" and cut.size and len(points) > 36:
            # Crossfades can corrupt the last samples before the cloth
            # disappears. Keep only the uninterrupted observations. Export
            # still requires the next layout to confirm a complete path.
            broken = ~np.isfinite(points).all(axis=(1, 2))
            broken[1:] |= (
                np.linalg.norm(np.diff(points, axis=0), axis=2) > w * 0.18
            ).any(axis=1)
            if broken.any() and broken.argmax() >= len(points) - 5:
                points = points[: broken.argmax()]
    if np.isnan(points).any():
        warnings.append("Tracking gap")
    if (np.linalg.norm(np.diff(points, axis=0), axis=2) > w * 0.18).any():
        warnings.append("Position jump")
    # Quantize to a 1000 x 500 table and retain the source clock for playback.
    points *= np.array([1000 / w, 500 / h])
    points = np.where(np.isnan(points), -1, np.rint(points)).astype(int)
    frames = np.column_stack(
        [
            np.rint((a[: len(points), 0] - a[0, 0]) * 1000).astype(int),
            points.reshape(-1, 6),
        ]
    )
    return frames.tolist(), warnings, int(fills[: len(points)].sum())


def restore_lead_in(track):
    """Only join scoreboard-free overhead samples immediately before live play."""
    candidate = track[:, 1] == 2
    if not candidate.any():
        return
    track[candidate, 1] = 0
    for stop in np.flatnonzero(candidate[:-1] & (track[1:, 1] == 1)) + 1:
        # Broadcast replays also lack a scoreboard. Only extend the start
        # of a live shot with a stationary, uninterrupted pre-shot layout.
        if stop < 6 or not candidate[stop - 6 : stop].all():
            continue
        layout = track[stop - 6 : stop, 2:]
        dt = np.diff(track[stop - 6 : stop + 1, 0])
        if (
            (dt > 0).all()
            and (dt <= 0.1).all()
            and (layout >= 0).all()
            and np.ptp(layout, axis=0).max() <= 4
        ):
            track[stop - 6 : stop, 1] = 1
    track[track[:, 1] == 0, 2:] = -1


def carry_resting_ball(previous, shot, clip, idx):
    """Use only an adjacent, settled layout and an independently observed return."""
    if (
        idx < 6
        or previous["set"] != shot["set"]
        or previous["flags"]
        or not previous["postMatch"]
        or not shot["scoreMatch"]
        or previous["post"] != shot["observed"][:2]
        or len(previous["frames"]) < 14
        or previous["time"] + previous["frames"][-1][0] / 1000 >= shot["time"]
    ):
        return None
    tail = np.asarray(previous["frames"][-14:])[:, 1:].reshape(-1, 3, 2)
    if (tail < 0).any() or np.ptp(tail, axis=0).max() > 6:
        return None
    rest = np.median(tail[-5:], axis=0)
    window = clip[idx - 6 : idx + 54]
    scale = np.array([1000, 500]) / TABLE["tv"][2:]
    xy = window[:, 2:].reshape(-1, 3, 2) * scale
    hidden = np.flatnonzero(xy[0, :, 0] < 0)
    if len(hidden) != 1 or hidden[0] == shot["cue"]:
        return None
    ball = int(hidden[0])
    other = np.arange(3) != ball
    if (np.linalg.norm(xy[:5, other] - rest[other], axis=2) > 6).any():
        return None
    anchor = rest[ball]
    near = np.linalg.norm(xy[:, ball] - anchor, axis=1) <= 6
    # Stop before a cut, missing observation of a different ball, or possible
    # impact. Test the entire swept segment, including between sampled frames.
    missing = []
    streak = 0
    count = 0
    for i, row in enumerate(xy):
        if not window[i, 1] or (row[other] < 0).any():
            break
        if i:
            delta = row[other] - xy[i - 1, other]
            if (
                window[i, 0] - window[i - 1, 0] > 0.1
                or (np.linalg.norm(delta, axis=1) > 180).any()
            ):
                break
            offset = anchor - xy[i - 1, other]
            fraction = np.clip(
                (offset * delta).sum(axis=1)
                / np.maximum(1, (delta * delta).sum(axis=1)),
                0,
                1,
            )
            if (np.linalg.norm(offset - fraction[:, None] * delta, axis=1) < 32).any():
                break
        if row[ball, 0] < 0:
            missing.append(i)
            streak = 0
            continue
        if not missing:
            continue
        if near[i]:
            streak += 1
            if streak == 3:
                for m in missing:
                    window[m, 2 + 2 * ball : 4 + 2 * ball] = anchor / scale
                count += len(missing)
                missing = []
                streak = 0
        else:
            break
    return {"ball": ball, "samples": count} if count else None


def summarize(card, track, times, boards, profile, starts, video):
    events = expected(card)
    views = None
    centers = None
    if profile == "multi" and track.shape[1] == 20:
        views = track[:, 8:].reshape(-1, 2, 3, 2)
        track = track[:, :8].copy()
        track[:, 2:] = clean(track[:, 2:].reshape(-1, 3, 2)).reshape(-1, 6)
    elif profile == "tv":
        if track.shape[1] == 14:
            centers = track[:, 8:]
        track = track[:, :8].copy()
        restore_lead_in(track)
        track[:, 2:] = clean(
            track[:, 2:].reshape(-1, 3, 2), min_jump=TABLE["tv"][2] * 0.18
        ).reshape(-1, 6)
    obs = observe(track, times, boards, profile, starts, views is not None)
    matched, extras = align(events, obs)
    delay = 10 if profile == "multi" else 0
    for j, (e, o) in enumerate(zip(events, matched)):
        e["flags"] = []
        if not o:
            e.update(
                flags=["No shot detected"], frames=[], scoreMatch=False, postMatch=False
            )
            continue
        e.update(
            time=o["time"],
            observed=o["observed"],
            scoreMatch=difference(e, o) == (0, 0),
        )
        if views is None:
            idx = o["frame"]
            clip = track
            if (
                profile == "tv"
                and j
                and idx >= 6
                and (track[idx - 6, 2:] < 0).any()
                and matched[j - 1]
                and o["ball"] == e["cue"]
                and not any(
                    matched[j - 1]["time"] < x["time"] < o["time"] for x in extras
                )
            ):
                clip = track[idx - 6 : idx + 300].copy()
                idx = 6
                carried = carry_resting_ball(events[j - 1], e, clip, idx)
                if carried:
                    e["carried"] = carried
            frames, flags, filled = trace(clip, idx, profile)
            if (
                centers is not None
                and flags == ["Cut or still moving"]
                and len(frames) >= 36
            ):
                # Match the source clock even when the overhead view started
                # less than six samples before the strike.
                first = max(0, o["frame"] - 6)
                while first < o["frame"] and not track[first, 1]:
                    first += 1
                end = first + len(frames)
                measured = centers[end - 10 : end]
                tracked = np.asarray(frames[-10:])[:, 1:]
                if (measured >= 0).all() and np.abs(measured - tracked).max() <= 5:
                    e["endCenters"] = measured.round(3).tolist()
            if profile == "tv" and frames and not set(flags) - {"Cut or still moving"}:
                frames = straighten(frames)
        else:
            clip, idx, used, support = combine(track, views, o["frame"])
            frames, flags, filled = trace(clip, idx, profile, used)
            start = max(0, idx - 6)
            e["otherViews"] = support
            e["recovered"] = int(used[start : start + len(frames)].sum())
            if not flags:
                frames = straighten(frames)
        e.update(frames=frames, flags=flags, interpolated=int(filled))
        if not e["scoreMatch"]:
            flags.append("Check scoreboard")
        if e["cue"] != o["ball"]:
            flags.append("Check cue ball")
        if any(
            abs(extra["time"] - o["time"]) < 50 and extra["observed"] == o["observed"]
            for extra in extras
        ):
            flags.append("Ambiguous movement")
        live = o["time"] - delay
        until = live + (32 if profile == "tv" else 24)
        if j + 1 < len(matched) and matched[j + 1]:
            until = min(until, matched[j + 1]["time"] - delay - 2)
        post = boards[times.searchsorted(live + 1) : times.searchsorted(until)]
        valid = post[:, :2]
        # Use the last stable pair, not the reading closest to the desired score.
        seen = None
        for k in range(len(valid) - 1, 0, -1):
            if (valid[k] >= 0).all() and (valid[k] == valid[k - 1]).all():
                seen = valid[k].tolist()
                break
        e["post"] = seen
        want = e["after"]
        if e["shot"] < e["run"]:
            want = matched[j + 1]["observed"][:2] if matched[j + 1] else None
        e["postMatch"] = bool(seen and seen == want and e["scoreMatch"])
        if not e["postMatch"]:
            flags.append("Check result")
    # Compare consecutive video readings to each official turn as a whole.
    # The feed provides conversion counts but no order within a run.
    turns = []

    for key, group in groupby(
        events, key=lambda e: (e["set"], e["inning"], e["player"])
    ):
        run = list(group)
        first = run[0]
        side = first["player"]
        current = first["before"]
        gains = []
        for e in run:
            if (
                e.get("observed", [])[:2] != current
                or not e.get("post")
                or not e["postMatch"]
            ):
                break
            post = e["post"]
            if post[1 - side] != current[1 - side]:
                break
            gains.append(post[side] - current[side])
            current = post
        capped = (
            first["before"][side] + first["run"] + first["twos"] - first["after"][side]
        )
        passed = (
            len(gains) == len(run)
            and current == first["after"]
            and gains.count(2) == first["twos"] - capped
            and gains.count(1) == first["run"] - first["twos"] + capped
            and (len(run) == first["run"] or gains[-1] == 0)
        )
        for e in run:
            if not passed:
                e["flags"].append("Check turn")
        turns.append(
            {
                "set": key[0],
                "inning": key[1],
                "player": side,
                "scoreMatch": passed,
                "deltas": gains,
                "capped": bool(capped),
            }
        )
    return {
        "turns": turns,
        "code": card["code"],
        "players": [p["name"] for p in card["sets"][0]["players"]],
        "video": video,
        "profile": profile,
        "shots": events,
        "extra": extras,
        "totals": [[p["points"] for p in s["players"]] for s in card["sets"]],
    }

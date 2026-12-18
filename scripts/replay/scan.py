"""Extract time-stamped ball candidates from 720p PBA video. CPU only."""

import json
import os
from zipfile import BadZipFile

import av
import cv2 as cv
import numpy as np
from overlay import fields

# Inner cushions at 1280 x 720, measured on Harim 2026.
TABLE = {"tv": (253, 130, 768, 381), "multi": (722, 54, 500, 249)}
# Bump when the frame extraction, calibration or checkpoint schema changes.
VERSION = "harim-720p-v5"
BALL_CORE = cv.getStructuringElement(cv.MORPH_ELLIPSE, (5, 5))
TV_CORE = cv.getStructuringElement(cv.MORPH_ELLIPSE, (7, 7))
DOT = np.ones((3, 3), np.uint8)


def cache_version(camera):
    if camera == "tv":
        return "harim-tv-v10"
    return VERSION if camera == "multi" else "harim-720p-v1"


def tv_overhead(im):
    """Recognize the fixed table while the score graphic fades in."""
    # Blue cushions above and below the cloth, with wood immediately outside.
    cushions = im[[118, 521], 270:1000:8]
    rails = im[[103, 535], 270:1000:8]
    blue = cv.inRange(cushions, (125, 70, 0), (255, 210, 120))
    wood = rails[:, :, 2].astype(int) - rails[:, :, 0] > 12
    return bool((blue.mean(axis=1) > 180).all() and (wood.mean(axis=1) > 0.65).all())


def tv_live(im):
    # A gold player caption can brighten the usually black header for an
    # entire turn. Require both score boxes and the overhead rails in that case.
    if im[570:585, 60:260:4].mean() < 40:
        return 1
    if not tv_overhead(im):
        return 0
    return 1 if fields(im[566:652, 272:346], "tv") else 2


def cue_shaft(mask, contour):
    """A thin highlight with a collinear continuation beyond a ball's footprint."""
    (x, y), (w, h), angle = cv.minAreaRect(contour)
    if max(w, h) < 12:
        return False
    theta = np.deg2rad(angle + (90 if h > w else 0))
    offsets = np.arange(18, 49, 3)
    for sign in (-1, 1):
        xx = np.rint(x + sign * offsets * np.cos(theta)).astype(int)
        yy = np.rint(y + sign * offsets * np.sin(theta)).astype(int)
        inside = (xx >= 0) & (yy >= 0) & (xx < mask.shape[1]) & (yy < mask.shape[0])
        if np.count_nonzero(mask[yy[inside], xx[inside]]) >= 8:
            return True
    return False


def tv_centers(im, positions):
    """Measure the colour centroid near each TV detection before rounding.

    Use the full image so the cushion itself doesn't crop a ball's edge.
    These observations are independent of any next-shot position.
    """
    x0, y0, width, height = TABLE["tv"]
    centers = np.full((3, 2), -1.0, np.float32)
    for b, (x, y) in enumerate(np.asarray(positions).reshape(3, 2)):
        if x < 0 or y < 0:
            continue
        cx, cy = round(x + x0), round(y + y0)
        blue, green, red = (
            im[cy - 12 : cy + 13, cx - 12 : cx + 13]
            .astype(np.float32)
            .transpose(2, 0, 1)
        )
        signal = (red - blue, red + green, red - green)[b]
        background = np.median(signal)
        contrast = np.partition(signal.ravel(), -35)[-35] - background
        if contrast < 70:
            continue
        moments = cv.moments((signal > background + 0.55 * contrast).astype(np.uint8))
        area = moments["m00"]
        if not 65 <= area <= 280:
            continue
        offset = np.array([moments["m10"], moments["m01"]]) / area - 11.5
        if np.linalg.norm(offset) < 6:
            centers[b] = (offset + [cx - x0, cy - y0]) * [1000 / width, 500 / height]
    return centers.ravel()


def locate(im, profile):
    tv = profile == "tv"
    target = 160 if tv else 54 if profile == "live" else 73
    # Table 7's compressed red highlights can reach hue 10.
    split = 13 if profile in ("multi", "live") else 6 if tv else 10
    hsv = cv.cvtColor(im, cv.COLOR_BGR2HSV)
    masks = [
        cv.inRange(hsv, (split, 105, 115), (31, 255, 255)),
        cv.inRange(hsv, (0, 0, 182), (179, 108, 255)),
        cv.inRange(hsv, (155, 120, 85), (180, 255, 255))
        | cv.inRange(hsv, (0, 125, 85), (split - 1, 255, 255)),
    ]
    result = []
    for b, mask in enumerate(masks):
        if tv:
            # Motion blur mixes the ball colour with the cloth. The cue
            # shaft is bright but much thinner than a ball, even at speed.
            if b == 1:
                highlights = cv.inRange(im, (130, 166, 118), (255, 255, 255))
                mask = cv.morphologyEx(highlights, cv.MORPH_OPEN, TV_CORE)
            elif b == 2:
                mask |= cv.inRange(hsv, (140, 48, 82), (179, 255, 255))
        if profile in ("multi", "live") and b == 1:
            # Separate the round white ball from narrow cues and shirt lettering.
            mask = cv.morphologyEx(mask, cv.MORPH_CLOSE, DOT)
            mask = cv.morphologyEx(mask, cv.MORPH_OPEN, BALL_CORE)
        found = []
        for mode in range(2 if b == 0 and tv else 1):
            if mode:
                mask = cv.inRange(im, (15, 104, 112), (189, 197, 255))
                mask = cv.morphologyEx(mask, cv.MORPH_OPEN, TV_CORE)
            contours, _ = cv.findContours(
                mask, cv.RETR_EXTERNAL, cv.CHAIN_APPROX_SIMPLE
            )
            for c in contours:
                x, y, w, h = cv.boundingRect(c)
                if min(w, h) < (5 if tv else 4) or max(w, h) > (72 if tv else 28):
                    continue
                area = cv.contourArea(c)
                if target * 0.14 <= area <= target * (6 if tv else 3.3):
                    penalty = 0
                    if tv or profile == "multi":
                        # A cue, glove or sponsor label can have the same
                        # colour and area. Prefer candidates surrounded by cloth.
                        cx, cy = x + w // 2, y + h // 2
                        radius = 21 if tv else 12
                        patch = im[
                            max(0, cy - radius) : cy + radius + 1 : 2,
                            max(0, cx - radius) : cx + radius + 1 : 2,
                        ]
                        blue = cv.countNonZero(
                            cv.inRange(patch, (120, 60, 0), (255, 225, 140))
                        )
                        fraction = blue / (patch.shape[0] * patch.shape[1])
                        if fraction < 0.16:
                            continue
                        penalty = max(0, 0.68 - fraction) * (650 if tv else 135)
                        if tv and b == 0:
                            # A blurred yellow ball loses saturation. Keep
                            # its long footprint ahead of a glove by the rail.
                            if fraction < 0.5 and mode:
                                continue
                            penalty = max(0, 0.8 - fraction) * 1200
                            if mode:
                                penalty += 45
                            if im[cy, cx, 0] > 155 and im[cy, cx, 1] > 166:
                                penalty += 200
                        if tv and b == 1:
                            if (
                                result[0] >= 0
                                and (cx - result[0]) ** 2 + (cy - result[1]) ** 2 < 100
                            ):
                                continue
                            # A diagonal cue can break into ball-sized blobs.
                            # Its width across the shaft stays narrow, while
                            # the ball retains a wider core even under blur.
                            if min(cv.minAreaRect(c)[1]) < 9:
                                # A clipped ball can also be narrow. Its warm
                                # ivory core distinguishes it from a grey cue.
                                core = im[cy - 2 : cy + 3, cx - 2 : cx + 3]
                                warmth = core[:, :, 2].mean() - core[:, :, 0].mean()
                                if warmth < 20:
                                    # Immediately after a strike the blurred ball
                                    # can line up with the cue but mix with blue cloth.
                                    if warmth >= -35 and cue_shaft(highlights, c):
                                        continue
                                    penalty += 170
                    found.append(
                        (
                            (
                                min(abs(area - target * 0.85), 70)
                                if tv and b == 0
                                else abs(area - target * 0.85)
                            )
                            + abs(w - h) * 2
                            + penalty,
                            x + w / 2,
                            y + h / 2,
                        )
                    )
            if found and not (tv and b == 0 and min(found)[0] > 100):
                break
        result.extend(min(found)[1:] if found else (-1, -1))
    return result


# Table 7. Project the ball centres, not the cloth plane. The lower-right
# panel switches between two end cameras, both cropped below the scoreboard.
PLANE = np.float32([(0, 0), (500, 0), (500, 249), (0, 249)])
LIVE = [
    cv.getPerspectiveTransform(np.float32(corners), PLANE)
    for corners in (
        [(19.5, 359), (72.6, 8), (266.2, 7.4), (330, 360)],
        [(512, 174), (314, 506), (36, 407), (321, 140)],
        [(320, 121), (603, 370), (336, 487), (131, 164)],
    )
]


def winner_graphic(table):
    # Translucent set results leave roughly 30% of the cloth brightness.
    return (
        cv.countNonZero(cv.inRange(table[172:185, 20:120], (60, 25, 0), (95, 60, 15)))
        > 950
    )


def dim_ball(panel, low, high):
    mask = cv.inRange(panel, low, high)
    candidates = []
    for c in cv.findContours(mask, cv.RETR_EXTERNAL, cv.CHAIN_APPROX_SIMPLE)[0]:
        x, y, w, h = cv.boundingRect(c)
        if 5 <= min(w, h) and max(w, h) <= 14 and cv.contourArea(c) > 15:
            candidates.append((abs(w - h) + abs(w - 10), x + w / 2, y + h / 2))
    return min(candidates)[1:] if candidates else (-1, -1)


def live_views(im, dim=False):
    side = im[360:635, 640:]
    # The blue cloth extends into opposite corners in the two views.
    left = side[205:238:3, 155:195:3]
    right = side[205:238:3, 448:488:3]

    def cloth(region):
        return cv.countNonZero(cv.inRange(region, (125, 70, 0), (255, 210, 120)))

    delta = cloth(left) - cloth(right)
    views = []
    for panel, camera in ((im[250:615, 155:495], 0), (side, 2 if delta > 0 else 1)):
        if camera and abs(delta) < 35:
            views.extend([-1] * 6)
            continue
        if not camera and dim:
            raw = np.float32(
                [
                    [
                        dim_ball(panel, (0, 44, 34), (64, 110, 100)),
                        dim_ball(panel, (60, 53, 34), (115, 120, 100)),
                        dim_ball(panel, (0, 0, 25), (105, 61, 135)),
                    ]
                ]
            )
        else:
            raw = np.float32(locate(panel, "live")).reshape(1, 3, 2)
        xy = cv.perspectiveTransform(raw, LIVE[camera])[0]
        xy[
            (raw[0, :, 0] < 0) | (xy < 0).any(axis=1) | (xy > [500, 249]).any(axis=1)
        ] = -1
        views.extend(xy.ravel())
    return views


# Clockwise from top left within the right-hand camera panel. These are
# Harim-specific cushion edges, not inferred from the player's position.
CORNERS = {
    "T3": [(78, 48), (582, 46), (581, 296), (80, 299)],
    "T4": [(72, 49), (568, 52), (569, 298), (71, 298)],
    "T5": [(70, 52), (569, 51), (569, 298), (72, 302)],
    "T6": [(80, 61), (586, 57), (588, 310), (82, 313)],
    "T8": [(77, 59), (570, 64), (568, 308), (75, 306)],
}


def transform(camera):
    if camera in TABLE:
        return None
    _, _, w, h = TABLE["multi"]
    return cv.getPerspectiveTransform(
        np.float32(CORNERS[camera]), np.float32([(0, 0), (w, 0), (w, h), (0, h)])
    )


def extract(path, camera, offset, duration, start=0):
    matrix = transform(camera)
    profile = "multi" if matrix is not None else camera
    x, y, w, h = TABLE[profile]
    data, boards, stamps, live, centers = [], [], [], [], []
    with av.open(str(path)) as src:
        stream = src.streams.video[0]
        stream.thread_count = 2
        if (stream.width, stream.height) != (1280, 720):
            raise ValueError("Expected 1280x720")
        base = (stream.start_time or 0) * float(stream.time_base)
        if start:
            src.seek(round((base + start) * av.time_base))
        next_sample, next_board = start, start
        for frame in src.decode(stream):
            if (
                frame.time is None
            ):  # Missing PTS in a transport stream, no timing evidence.
                continue
            t = frame.time - base
            if t >= start + duration - 0.001:
                break
            if t + 0.001 < next_sample:
                continue
            next_sample += 1 / 15
            im = frame.to_ndarray(format="bgr24")
            if t + 0.001 >= next_board:
                if profile == "tv":
                    board = im[566:652, 272:346]
                else:
                    board = np.hstack(
                        [im[635:681, lo : lo + 56] for lo in (499, 612, 726)]
                    )
                boards.append(board)
                stamps.append(t + offset)
                next_board += 0.5
            table = (
                im[y : y + h, x : x + w]
                if matrix is None
                else cv.warpPerspective(im[:360, 640:], matrix, (w, h))
            )
            probe = table[::10, ::10]
            blue = cv.inRange(probe, (125, 70, 0), (255, 210, 120))
            # Final-score graphics can cover the bottom third of the replay.
            valid = cv.countNonZero(blue) > blue.size * (
                0.58 if camera == "multi" else 0.78
            )
            if profile == "tv" and valid:
                valid = tv_live(im)
            pos = locate(table, camera) if valid else [-1] * 6
            if camera == "multi":
                dim = winner_graphic(table)
                if dim and valid:
                    # Recover the dimmed white ball below the player name.
                    cx, cy = dim_ball(
                        table[169:, 12:377], (25, 32, 34), (138, 126, 125)
                    )
                    if cx >= 0:
                        pos[2:4] = [cx + 12, cy + 169]
                live.append(live_views(im, dim))
            if profile == "tv":
                centers.append(tv_centers(im, pos) if valid else [-1] * 6)
            data.append([t + offset, int(valid), *pos])
    if len(data) < duration * 15 - 3 or not boards:
        raise ValueError(f"Incomplete decode: {path} {start} {duration} {len(data)}")
    return {
        **({"live": np.array(live)} if live else {}),
        **({"centers": np.asarray(centers, dtype=np.float32)} if centers else {}),
        "data": np.array(data),
        "boards": np.array(boards),
        "stamps": np.array(stamps),
    }


def cached(dest, key):
    if not dest.is_file():
        return False
    try:
        with np.load(dest) as saved:
            return (
                str(saved["key"]) == key
                and len(saved["data"]) > 0
                and (
                    not key.startswith(cache_version("tv") + ":")
                    or saved["centers"].shape == (len(saved["data"]), 6)
                )
                and (
                    not key.startswith(VERSION + ":")
                    or saved["live"].shape == (len(saved["data"]), 12)
                )
                and len(saved["boards"]) == len(saved["stamps"]) > 0
            )
    except (OSError, ValueError, KeyError, BadZipFile, EOFError):
        return False


def scan_part(job):
    path, profile, offset, duration, start, dest, *remote = job
    cv.setNumThreads(1)
    if remote:
        key = remote[0]
    else:
        stat = path.stat()
        key = f"{cache_version(profile)}:{profile}:{stat.st_size}:{stat.st_mtime_ns}:{offset}:{duration}:{start}"
    if cached(dest, key):
        return False
    result = extract(path, profile, offset, duration, start)
    tmp = dest.with_suffix(f".{os.getpid()}.tmp")
    with tmp.open("wb") as f:
        np.savez_compressed(f, key=key, **result)
    tmp.replace(dest)
    return True


def segments(folder, profile):
    meta = json.loads((folder / "meta.json").read_text())
    cache = folder / "tracks"
    cache.mkdir(exist_ok=True)
    for i, (offset, duration) in enumerate(meta["parts"]):
        yield folder / f"{i:04}.ts", profile, offset, duration, 0, cache / f"{i:04}.npz"

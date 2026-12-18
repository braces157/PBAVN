"""Register the two live cameras against a delayed Harim T7 overhead shot."""

import cv2 as cv
import numpy as np
from scan import LIVE, PLANE

# Opposite-end shots have similar cloth silhouettes. Map the two possible
# projections back through their panel coordinates before registering.
REVERSE = [
    cv.getPerspectiveTransform(np.float32(corners), PLANE) @ np.linalg.inv(camera)
    for camera, corners in zip(
        LIVE[1:],
        (
            [(49, 379), (327, 138), (512, 176), (310, 492)],
            [(331, 486), (121, 176), (306, 129), (596, 367)],
        ),
    )
]


def distance(delta):
    return np.linalg.norm(delta, axis=-1)


def register(times, view, clock, overhead, delay):
    """Require moving balls at matching positions, not just a static layout."""
    best = (0, 0.0)
    aligned = None
    # A switch can show the opposite end of the table. Reject uncalibrated
    # angles if their moving points don't agree with this overhead shot.
    moving = np.zeros(overhead.shape[:2], bool)
    moving[1:] = (distance(np.diff(overhead, axis=0)) > 2) & (overhead[:-1, :, 0] >= 0)
    for offset in range(-5, 6):
        target = clock - delay + offset / 15
        ids = np.searchsorted(times, target)
        ids = np.clip(ids, 1, len(times) - 1)
        ids -= (target - times[ids - 1] < times[ids] - target).astype(int)
        xy = view[ids].copy()
        xy[np.abs(times[ids] - target) > 0.05] = -1
        candidates = [xy]
        if delay == 8.8:
            for matrix in REVERSE:
                reverse = cv.perspectiveTransform(xy, matrix)
                reverse[
                    (xy[:, :, 0] < 0)
                    | (reverse < 0).any(axis=2)
                    | (reverse > [500, 249]).any(axis=2)
                ] = -1
                candidates.append(reverse)
        for candidate in candidates:
            valid = moving & (overhead[:, :, 0] >= 0) & (candidate[:, :, 0] >= 0)
            error = distance(candidate - overhead)
            close = valid & (error < 7)
            score = (close.sum(), -error[close].sum())
            if score[0] >= 10 and score > best and score[0] >= valid.sum() * 0.35:
                best, aligned = score, candidate
    return aligned


def cushion_turn(path):
    """Require travel towards and away from the same rail on both sides of a jump."""
    if (path < 0).any():
        return False
    for axis, limit in enumerate((500, 249)):
        for gap in (path[:, axis], limit - path[:, axis]):
            i = int(gap.argmin())
            if 2 <= i < len(gap) - 2 and 0 <= gap[i] <= 13:
                delta = np.diff(gap)
                if (delta[:i] < -3).all() and (delta[i:] > 3).all():
                    return True
    return False


def clean(points, *, min_jump=0):
    # Short excursions to a sleeve or a logo followed by immediate recovery.
    points = points.copy()
    for length in (1, 2, 3):
        left, right = points[: -length - 1], points[length + 1 :]
        jump = distance(points[1:-length] - left)
        back = distance(points[length:-1] - right)
        glitch = (
            (left[:, :, 0] >= 0)
            & (right[:, :, 0] >= 0)
            & (
                ((distance(right - left) < 8) & (jump > 28) & (back > 28))
                | ((distance(right - left) < 50) & (jump > 95) & (back > 95))
            )
        )
        # Small excursions can also occur when a hand passes over a resting
        # ball. Require slow motion on both sides to preserve fast rebounds.
        glitch[1:-1] |= (
            (left[1:-1, :, 0] >= 0)
            & (right[1:-1, :, 0] >= 0)
            & (distance(left[1:-1] - left[:-2]) < 5)
            & (distance(right[1:-1] - right[2:]) < 5)
            & (distance(right[1:-1] - left[1:-1]) < 8)
            & (jump[1:-1] > 12)
            & (back[1:-1] > 8)
        )
        if min_jump:
            glitch &= (jump > min_jump) & (back > min_jump)
        else:
            # A rapid out-and-back on the 500 x 249 multi-camera panel
            # can look like a brief false detection at the original spot.
            for i, ball in np.argwhere(glitch):
                if (
                    i > 0
                    and i + length + 2 < len(points)
                    and cushion_turn(points[i - 1 : i + length + 3, ball])
                ):
                    glitch[i, ball] = False
        for step in range(1, length + 1):
            points[step : step + len(left)][glitch] = -1
    return points


def combine(track, views, idx):
    start = max(0, idx - 18)
    end = min(len(track), idx + 300)
    clip = track[start:end].copy()
    points = clip[:, 2:].reshape(-1, 3, 2)
    points[:] = clean(points)
    # After the overhead feed cuts, only a registered live view can supply
    # additional frames. Never rejoin a later overhead scene.
    cut = np.flatnonzero(clip[idx - start :, 1] == 0)
    if len(cut):
        points[idx - start + cut[0] :] = -1
    support = []
    for view, delay in zip(views.transpose(1, 0, 2, 3), (9.8, 8.8)):
        aligned = register(track[:, 0], view, clip[:, 0], points, delay)
        if aligned is not None:
            for shift in (1, 2):
                neighbor = np.roll(points, shift, axis=1)
                aligned[
                    (neighbor[:, :, 0] >= 0) & (distance(aligned - neighbor) < 7)
                ] = -1
            support.append(clean(aligned))
    # A frozen panel repeats the same layout, then skips forward. Re-read
    # that interval from the live cameras when they show continuous travel.
    if support:
        speed = distance(np.diff(points, axis=0))
        for j, b in np.argwhere(speed > 15):
            if min(points[j, b, 0], points[j + 1, b, 0]) < 0:
                continue
            first = j
            while first > 0 and j - first < 45 and speed[first - 1, b] < 1.5:
                first -= 1
            if (
                first > idx - start
                and j - first >= 3
                and any(
                    (
                        (distance(view[first + 1 : j + 1, b] - points[first, b]) > 12)
                        & (view[first + 1 : j + 1, b, 0] >= 0)
                    ).sum()
                    >= 3
                    for view in support
                )
            ):
                points[first + 1 : j + 1, b] = -1
    used = np.zeros(points.shape[:2], bool)
    for other in support:
        # Only use a colour the two views have seen together on this shot.
        both = (points[:, :, 0] >= 0) & (other[:, :, 0] >= 0)
        corroborated = (both & (distance(points - other) < 8)).sum(axis=0) >= 5
        missing = (points[:, :, 0] < 0) & (other[:, :, 0] >= 0) & corroborated
        # Never substitute a different ball or a score graphic for a lost one.
        for shift in (1, 2):
            neighbor = np.roll(points, shift, axis=1)
            missing &= (neighbor[:, :, 0] < 0) | (distance(other - neighbor) > 7)
        for shift in (-1, 1):
            neighbor = np.roll(points, shift, axis=0)
            neighbor[0 if shift == 1 else -1] = -1
            missing &= (neighbor[:, :, 0] < 0) | (distance(other - neighbor) < 90)
        points[missing] = other[missing]
        used |= missing
    # Keep a live frame with a single missing ball. trace() still checks gaps.
    clip[(points[:, :, 0] >= 0).sum(axis=1) >= 2, 1] = 1
    return clip, idx - start, used, len(support)


def straighten(frames):
    """Remove sub-ball detection jitter without smoothing across rebounds."""
    data = np.asarray(frames)
    for path in data[:, 1:].reshape(-1, 3, 2).transpose(1, 0, 2):
        # Split until each sample lies within 1.5 camera pixels of its leg.
        parts = [(0, len(path) - 1)]
        while parts:
            i, j = parts.pop()
            if j - i < 2:
                continue
            delta = path[j] - path[i]
            segment = path[i + 1 : j]
            fraction = np.clip(
                (segment - path[i]) @ delta / max(1, delta @ delta), 0, 1
            )
            projected = path[i] + fraction[:, None] * delta
            error = distance(segment - projected)
            if error.max() > 3:
                k = i + 1 + int(error.argmax())
                parts.extend([(i, k), (k, j)])
            else:
                segment[:] = np.rint(projected)
    return data.tolist()

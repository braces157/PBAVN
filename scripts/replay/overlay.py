"""Read the score overlay independently of the official scorecard."""

from pathlib import Path

import cv2 as cv
import numpy as np


def fields(b, profile):
    if profile == "multi":
        if (
            b[1:12, 74:95].mean() > 150
            or min(b[2:7, 16:39, 1].mean(), b[2:7, 130:150, 1].mean()) < 135
        ):
            return []
        return [b[5:40, x : x + 51, 2] < 135 for x in (2, 115)] + [
            b[16:42, 62:106, 1] > 160
        ]
    if (
        b[1:19, 40:52].mean() > 60
        or min(b[29:54, 9:36, 1].mean(), b[59:85, 9:36, 1].mean()) < 122
    ):
        return []
    return [b[y : y + 26, 9:37, 1] < 125 for y in (28, 58)] + [
        b[1:21, 52:74, 1] > 140,
        b[1:21, 3:23, 1] > 140,
    ]


def glyphs(mask):
    pixels = np.uint8(mask) * 255
    boxes = sorted(
        cv.boundingRect(c)
        for c in cv.findContours(pixels, cv.RETR_EXTERNAL, cv.CHAIN_APPROX_SIMPLE)[0]
    )
    return [
        cv.resize(pixels[y : y + h, x : x + w], (12, 18), interpolation=cv.INTER_AREA)
        for x, y, w, h in boxes
        if h >= mask.shape[0] * 0.52 and w > 2 and w < mask.shape[1] * 0.72
    ]


def templates(profile):
    result = []
    for group in (0, 1):
        image = cv.imread(
            str(Path(__file__).with_name(profile + str(group) + ".png")), 0
        )
        samples = image.reshape(10, 18, -1, 12).transpose(0, 2, 1, 3).reshape(-1, 216)
        labels = np.repeat(np.arange(10), len(samples) // 10)
        valid = samples.max(axis=1) > 0
        result.append((samples[valid].astype(np.float32), labels[valid]))
    return result


def read(boards, profile):
    models = templates(profile)
    output = []
    for b in boards:
        scores = []
        for i, mask in enumerate(fields(b, profile)):
            samples, labels = models[int(i > 1)]
            digits = []
            for glyph in glyphs(mask):
                errors = np.abs(samples - glyph.reshape(1, -1)).mean(axis=1)
                if errors.min() > 45:
                    digits = []
                    break
                digits.append(str(labels[errors.argmin()]))
            scores.append(int("".join(digits)) if 0 < len(digits) <= 2 else -1)
        if len(scores) == 3:
            scores.append(-1)
        output.append(scores or [-1] * 4)
    return np.array(output)

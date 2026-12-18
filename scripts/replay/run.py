"""Batch processor for a local 720p archive. Run with --help for options."""

import argparse
import json
import os
import re
import subprocess
import sys
from pathlib import Path

import av
import numpy as np
from analyze import load, summarize
from retrieve import scan_remote
from scan import scan_part, segments
from worker import batch

BASE = Path(__file__).resolve().parent


def write(path, text):
    tmp = path.with_suffix(f".{os.getpid()}.tmp")
    tmp.write_text(text, encoding="utf8")
    tmp.replace(path)


def viewer(path, matches):
    data = json.dumps(matches, separators=(",", ":")).replace("<", r"\u003c")
    write(
        path,
        (BASE / "viewer.html").read_text(encoding="utf8").replace("__REPLAYS__", data),
    )


def video_jobs(path, profile, cache, start=0, end=None):
    with av.open(str(path)) as f:
        length = f.duration / av.time_base
    end = min(length, end or length)
    cache.mkdir(parents=True, exist_ok=True)
    if start >= end:
        raise ValueError("Empty video interval")
    for a in range(int(start), int(np.ceil(end)), 40):
        yield path, profile, 0, min(40, end - a), a, cache / f"{a}.npz"


def sources(game):
    profile = game["profile"]
    if profile == "multi":
        src = game["sets"]
        if len({s["video"] for s in src}) != 1:
            raise ValueError("Split table feed")
        yield (
            src[0]["video"],
            [s["start"] for s in src],
            max(0, src[0]["start"] - 25),
            src[-1]["end"],
            None,
        )
    elif game.get("fullVideo"):
        yield game["fullVideo"], [0], 0, None, None
    else:
        for i, s in enumerate(game["sets"], 1):
            yield s["video"], [0], 0, None, i


def regulation(game, folder, pool, fetch=False):
    profile = game["profile"]
    camera = game["table"] if profile == "multi" and game["table"] != "T7" else profile
    code = game["code"]
    cardpath = folder / (code + ".json")
    if not cardpath.exists():
        subprocess.run(
            ["node", "--experimental-strip-types", str(BASE / "scorecard.mjs"), code],
            cwd=folder,
            check=True,
            timeout=120,
            creationflags=getattr(subprocess, "CREATE_NO_WINDOW", 0),
        )
    card = json.loads(cardpath.read_text(encoding="utf8"))
    if card["code"] != code or len(card["sets"]) != len(game["sets"]):
        raise ValueError("Check official set count")
    shootout = card["sets"][-1]["gameType"] == "GP99"
    if shootout != game["shootout"] or any(
        s["gameType"] == "GP99" for s in card["sets"][:-1]
    ):
        raise ValueError("Shootout conflicts with bracket")
    if shootout:
        card["sets"] = card["sets"][:-1]
        game = {**game, "sets": game["sets"][:-1]}
    if not card["sets"] or any(s["setNo"] != i for i, s in enumerate(card["sets"], 1)):
        raise ValueError("Missing regulation set")
    inputs = []
    for vid, starts, start, end, number in sources(game):
        if not re.fullmatch(r"[a-zA-Z0-9_-]{11}", vid):
            raise ValueError("Invalid source")
        # Resume from local HLS segments or a complete MP4 named by video ID.
        media = folder / vid
        if (media / "meta.json").exists():
            meta = json.loads((media / "meta.json").read_text())
            if meta["video"] != vid:
                raise ValueError("Wrong source")
            jobs = [
                job
                for job in segments(media, camera)
                if job[2] + job[3] > start and (end is None or job[2] < end)
            ]
        elif fetch and not media.with_suffix(".mp4").is_file():
            paths = scan_remote(
                folder / "cache" / code / vid, vid, start, end, camera, pool
            )
            a, t, b = load(paths, profile)
            inputs.append((vid, starts, number, a, t, b))
            continue
        else:
            jobs = list(
                video_jobs(
                    media.with_suffix(".mp4"),
                    camera,
                    folder / "cache" / code / vid,
                    start,
                    end,
                )
            )
        if not jobs:
            raise ValueError("No video")
        list(pool.map(scan_part, jobs))
        a, t, b = load([job[-1] for job in jobs], profile)
        inputs.append((vid, starts, number, a, t, b))
    if len(inputs) == 1:
        vid, starts, _, a, t, b = inputs[0]
        return summarize(card, a, t, b, profile, starts, vid)
    # Analyze each TV upload independently. Do not create motion across edits.
    combined = None
    first = card["sets"][0]["turns"]
    white = first["breaker"]
    if white is None:
        white = next(i for i, p in enumerate(first["players"]) if "(First)" in p)
    for vid, starts, number, a, t, b in inputs:
        current = card["sets"][number - 1]
        if current["setNo"] != number:
            raise ValueError("Check set order")
        part = summarize(
            {"code": code, "sets": [current], "white": white},
            a,
            t,
            b,
            profile,
            starts,
            vid,
        )
        for o in part["shots"] + part["extra"]:
            o["video"] = vid
        if combined is None:
            combined = part
        else:
            for k in ("shots", "extra", "turns", "totals"):
                combined[k].extend(part[k])
    return combined


def process(game, folder, pool, fetch=False):
    result = regulation(game, folder, pool, fetch)
    if game["shootout"]:
        # The shootout has different turn rules. Preserve the original video.
        result["shootout"] = game["sets"][-1]
    return result


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument(
        "folder",
        type=Path,
        help="Folder containing queue.json and <YouTube ID>.mp4 or segment directories",
    )
    parser.add_argument(
        "--fetch",
        action="store_true",
        help="Retrieve missing public VODs temporarily. Uses network and disk.",
    )
    parser.add_argument(
        "--codes",
        nargs="+",
        help="PSTCodes to run. Defaults to all indexed regulation sets.",
    )
    parser.add_argument("--workers", type=int, default=4)
    parser.add_argument(
        "--force",
        action="store_true",
        help="Rebuild reports from cached video observations",
    )
    parser.add_argument(
        "--minutes",
        type=int,
        default=0,
        help="Stop taking new matches after this many minutes",
    )
    parser.add_argument(
        "--scheduled", action="store_true", help="Use retry backoff and persist logs"
    )
    args = parser.parse_args()
    if args.scheduled:
        args.folder.mkdir(parents=True, exist_ok=True)
        with (args.folder / "worker.log").open(
            "a", encoding="utf8", buffering=1
        ) as log:
            import contextlib
            import traceback

            with contextlib.redirect_stdout(log), contextlib.redirect_stderr(log):
                try:
                    return batch(args, process, write, viewer)
                except Exception:  # noqa: BLE001 - pythonw has no error console
                    traceback.print_exc()
                    return 1
    return batch(args, process, write, viewer)


if __name__ == "__main__":
    sys.exit(main())

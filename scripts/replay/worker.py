"""A finite, restartable Harim queue. One writer per workspace."""

import contextlib
import hashlib
import json
import os
import re
import shutil
import sys
import time
from concurrent.futures import ProcessPoolExecutor

from export import APP_DATA, export


def revision(game):
    # Result validation evolves independently of expensive segment decoding.
    from pathlib import Path

    digest = hashlib.sha256(json.dumps(game, sort_keys=True).encode())
    base = Path(__file__).parent
    for file in (
        "analyze.py",
        "scan.py",
        "views.py",
        "overlay.py",
        "export.py",
        "run.py",
        "retrieve.py",
        "scorecard.mjs",
        game["profile"] + "0.png",
        game["profile"] + "1.png",
    ):
        digest.update((base / file).read_bytes())
    return digest.hexdigest()[:16]


@contextlib.contextmanager
def exclusive(folder):
    with (folder / "worker.lock").open("a+b") as handle:
        handle.seek(0)
        try:
            if os.name == "nt":
                import msvcrt

                msvcrt.locking(handle.fileno(), msvcrt.LK_NBLCK, 1)
            else:
                import fcntl

                fcntl.flock(handle, fcntl.LOCK_EX | fcntl.LOCK_NB)
        except OSError:
            yield False
            return
        yield True


def batch(args, process, write, viewer):
    folder = args.folder.resolve()
    folder.mkdir(exist_ok=True, parents=True)
    with exclusive(folder) as owned:
        if not owned:
            print("Replay worker already running")
            return 0
        return execute(args, folder, process, write, viewer)


def execute(args, folder, process, write, viewer):
    started = time.monotonic()
    queue = folder / "queue.json"
    if not queue.exists():
        from catalog import build, save, sync

        sync(folder)
        save(folder, build(folder))
    games = json.loads(queue.read_text(encoding="utf8"))
    if any(not re.fullmatch(r"[0-9]{1,12}", g["code"]) for g in games) or len(
        {g["code"] for g in games}
    ) != len(games):
        raise ValueError("Invalid or duplicate match identifier")
    eligible = sorted(
        (g for g in games if g["status"] in ("indexed", "shootout") and not g["out"]),
        key=lambda g: g["round"],
    )
    if args.codes and set(args.codes) - {g["code"] for g in eligible}:
        raise ValueError("Unknown or unready code")
    out = folder / "results"
    out.mkdir(exist_ok=True)
    state = folder / "status.json"
    records = json.loads(state.read_text())["matches"] if state.exists() else {}
    failures = 0

    def report(active=None):
        counts = {}
        for g in eligible:
            key = records.get(g["code"], {}).get("status", "pending")
            counts[key] = counts.get(key, 0) + 1
        write(
            state,
            json.dumps(
                {
                    "updated": time.strftime("%Y-%m-%d %H:%M:%S"),
                    "active": active,
                    "counts": counts,
                    "matches": records,
                },
                indent=2,
            ),
        )

    with ProcessPoolExecutor(args.workers) as pool:
        for game in eligible:
            code = game["code"]
            if args.codes and code not in args.codes:
                continue
            if args.minutes and time.monotonic() - started >= args.minutes * 60:
                break
            if (folder / "PAUSE").exists() or shutil.disk_usage(
                folder
            ).free < 4 * 1024**3:
                break
            dest = out / (code + ".json")
            last = records.get(code, {})
            version = revision(game)
            current = last.get("revision") == version
            if not args.force:
                if (
                    current
                    and last.get("status") in ("processed", "review")
                    and dest.exists()
                    and (APP_DATA / (code + ".json.gz")).exists()
                ):
                    continue
                if (
                    args.scheduled
                    and current
                    and (
                        last.get("attemptsFailed", 0) >= 3
                        or last.get("retry", 0) > time.time()
                    )
                ):
                    continue
            report(code)
            print("Processing", code, flush=True)
            result_revision = last.get("resultRevision")
            try:
                if dest.exists() and result_revision == version and not args.force:
                    result = json.loads(dest.read_text(encoding="utf8"))
                    if result["code"] != code:
                        raise ValueError("Wrong cached match ID")
                else:
                    result = process(game, folder, pool, args.fetch)
                    write(dest, json.dumps(result, separators=(",", ":")))
                    result_revision = version
                viewer(dest.with_suffix(".html"), [result])
                metrics = export(result)
                status = "processed" if metrics["complete"] else "review"
                records[code] = {
                    "status": status,
                    "revision": version,
                    "resultRevision": version,
                    **metrics,
                }
                print(code, records[code], flush=True)
            except Exception as err:  # noqa: BLE001 - keep independent matches running
                failures += 1
                count = last.get("attemptsFailed", 0) + 1 if current else 1
                reason = re.sub(r"https?://\S+", "[url]", str(err))[:220]
                records[code] = {
                    "status": "failed",
                    "revision": version,
                    **({"resultRevision": result_revision} if result_revision else {}),
                    "attemptsFailed": count,
                    "error": reason,
                    "retry": time.time() + 3600 * min(count, 3),
                }
                print(code, reason, file=sys.stderr, flush=True)
            report()
            if args.scheduled and failures >= 3:
                break
    report()
    return int(bool(failures))

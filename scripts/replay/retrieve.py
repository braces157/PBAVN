"""Optional retrieval of public 720p video segments for the Harim queue."""

import re
import shutil
import tempfile
import time
import urllib.request
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

from scan import cache_version, cached, scan_part


def scan_remote(
    cache: Path, video: str, start: float, end: float | None, profile, pool
):
    import yt_dlp

    if not re.fullmatch(r"[\w-]{11}", video):
        raise ValueError("Invalid video ID")
    cache.mkdir(parents=True, exist_ok=True)
    with yt_dlp.YoutubeDL(
        {
            "socket_timeout": 20,
            "quiet": True,
            "no_warnings": True,
            "format": "232/311",
            "js_runtimes": {"node": {}},
        }
    ) as y:
        info = y.extract_info(
            "https://www.youtube.com/watch?v=" + video, download=False
        )
    with urllib.request.urlopen(info["url"], timeout=20) as response:
        manifest = response.read().decode()
    parts = []
    urls = []
    t = 0
    for line in manifest.splitlines():
        if line.startswith("#EXTINF:"):
            duration = float(line.split(":")[1].split(",")[0])
        elif line.startswith("https://"):
            if t + duration > start and (end is None or t < end):
                parts.append([t, duration])
                urls.append(line)
            t += duration
    if not parts or "#EXT-X-ENDLIST" not in manifest:
        raise ValueError("Expected a completed VOD")
    dests = [cache / f"{i:05}.npz" for i in range(len(parts))]
    keys = [
        f"{cache_version(profile)}:{video}:{info['format_id']}:{profile}:{at:.6f}:{length:.6f}"
        for at, length in parts
    ]

    def download(i):
        offset, length = parts[i]
        dest = folder / f"{i:05}.ts"
        for attempt in range(4):
            try:
                with urllib.request.urlopen(urls[i], timeout=18) as response:
                    data = response.read()
                if not data or data[0] != 71 or len(data) % 188:
                    raise ValueError("Invalid transport stream")
                dest.write_bytes(data)
                return dest, profile, offset, length, 0, dests[i], keys[i]
            except (OSError, ValueError):
                if attempt == 3:
                    raise RuntimeError(f"Cannot read {video} segment {i}") from None
                time.sleep(2**attempt)

    missing = [i for i, dest in enumerate(dests) if not cached(dest, keys[i])]
    print(
        f"{video}: {len(parts) - len(missing)}/{len(parts)} segments cached", flush=True
    )
    # Bound raw storage; only observations persist across batches and restarts.
    with ThreadPoolExecutor(4) as network:
        for begin in range(0, len(missing), 32):
            if shutil.disk_usage(cache).free < 3 * 1024**3:
                raise OSError("Less than 3 GiB free")
            with tempfile.TemporaryDirectory(dir=cache) as tmp:
                folder = Path(tmp)
                jobs = list(network.map(download, missing[begin : begin + 32]))
                list(pool.map(scan_part, jobs))
            print(
                f"{video}: {len(parts) - len(missing) + begin + len(jobs)}/{len(parts)}",
                flush=True,
            )
    return dests

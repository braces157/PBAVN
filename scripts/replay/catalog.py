"""Join the Harim draw to Korean PBA TV uploads and PBA LIVE chapters."""

import csv
import itertools
import json
import re
from pathlib import Path

ALIASES = dict(
    zip(
        [
            "bulut",
            "capak",
            "cenet",
            "coklu",
            "dao",
            "hkobayashi",
            "hashas",
            "leppens",
            "ma",
            "martinez",
            "mayor",
            "montes",
            "morales",
            "mori",
            "ngo",
            "sanchez",
            "sayginer",
            "thon",
            "yuksel",
            "zapata",
        ],
        [
            "불루트",
            "차파크",
            "체네트",
            "초클루",
            "다오",
            "h고바야시",
            "하샤시",
            "레펀스",
            "마민껌",
            "마르티네스",
            "마요르",
            "몬테스",
            "모랄레스",
            "모리",
            "응오",
            "산체스",
            "사이그너",
            "톤",
            "윅셀",
            "사파타",
        ],
    )
)


def name(s):
    token = re.sub(r"[.#\s]", "", s.lower())
    if token[1:] == "nguyen":
        return token[0] + "응우옌"
    return "박흥식1" if token == "박흥식" else ALIASES.get(token, token)


def clock(s):
    t = 0
    for p in s.split(":"):
        t = t * 60 + int(p)
    return t


def sync(folder):
    """Cache official results and Korean channel metadata for the December event."""
    import urllib.request as net

    import yt_dlp

    base = "https://app.pbatour.org/mob/contest_new/"
    draw = []
    for rd in (128, 64, 32, 16, 8, 4, 2):
        for page in range(1, 1 + (rd // 2 + 19) // 20):
            url = (
                base
                + f"code_behind/contest_result_sur.asp?TourCode=276&iBLCode={rd}&iPage={page}&txt_Search="
            )
            req = net.Request(
                url,
                headers={
                    "Referer": base
                    + f"admin/contest_result_sur.asp?TourCode=276&sel_Round={rd}",
                    "X-Requested-With": "XMLHttpRequest",
                },
            )
            with net.urlopen(req, timeout=20) as r:
                html = r.read().decode()
            for block in html.split('<div class="set_box">')[1:]:
                names = re.findall(r'class="t_name">.*?/>\s*([^<]+)</span>', block)
                scores = re.findall(r'class="t_set">(\d)', block)
                code = re.search(r"setview\((\d+)\)", block)[1]
                table = re.search(r">(T\d+)</span>", block)[1]
                if len(names) != 2 or len(scores) != 2:
                    raise ValueError("Incomplete bracket")
                draw.append(
                    [rd, names, scores, code, table, "OUT" in block, "(P)" in block]
                )
    if len({g[3] for g in draw}) != 127:
        raise ValueError("Incomplete Harim results")
    (folder / "draw.json").write_text(json.dumps(draw))
    opts = {
        "quiet": True,
        "extract_flat": True,
        "playlistend": 450,
        "skip_download": True,
        "extractor_args": {"youtube": {"lang": ["ko"]}, "youtubetab": {"lang": ["ko"]}},
    }
    for file, channel in [
        ("tvsets", "channel/UCuXTHFVxa6tPC_jmqwpyOUA/videos"),
        ("live", "@TV-ou4mv/streams"),
    ]:
        with yt_dlp.YoutubeDL(opts) as y:
            listing = y.extract_info(
                "https://www.youtube.com/" + channel, download=False
            )
            entries = [
                {k: e.get(k) for k in ["id", "title", "duration"]}
                for e in listing["entries"]
                if "하림" in e["title"]
            ]
            if not entries:
                raise ValueError("No Harim entries in channel window")
            (folder / (file + ".json")).write_text(json.dumps(entries))
    for e in entries:
        if not re.search(r"2026년 12월 (?:[7-9]|10)일", e["title"]):
            continue
        with net.urlopen("https://www.youtube.com/watch?v=" + e["id"], timeout=20) as r:
            html = r.read().decode()
        marker = '"shortDescription":'
        if marker in html:
            desc, _ = json.JSONDecoder().raw_decode(html.split(marker, 1)[1])
            (folder / (e["id"] + ".txt")).write_text(desc, encoding="utf8")


def build(folder):
    games = json.loads((folder / "draw.json").read_text(encoding="utf8"))
    matches = []
    for rd, pair, score, code, table, out, penalty in games:
        count = 0 if out else sum(map(int, score)) + int(penalty)
        matches.append(
            {
                "code": code,
                "round": rd,
                "players": pair,
                "table": table,
                "out": out,
                "shootout": penalty,
                "profile": "tv" if table in ("T1", "T2") else "multi",
                "sets": [None] * count,
            }
        )

    def add(pair, number, source, table=None, rd=None):
        def key(p):
            return sorted(name(x) for x in p)

        candidates = [
            g
            for g in matches
            if not g["out"]
            and (not table or table == g["table"])
            and (not rd or rd == g["round"])
            and key(pair) == key(g["players"])
        ]
        if len(candidates) != 1:
            if number == 1:
                print("Unmatched", pair, table, rd)
            return
        g = candidates[0]
        if not 1 <= number <= len(g["sets"]) or g["sets"][number - 1]:
            print("Check duplicate or unexpected set", pair, number)
            g["conflict"] = True
            return
        g["sets"][number - 1] = source

    for e in json.loads((folder / "tvsets.json").read_text()):
        t = e["title"]
        if "하림" not in t or "LPBA" in t:
            continue
        pair = re.search(r"#([^# ]+)\s+vs\s+#([^# ]+)", t, re.IGNORECASE)
        number = re.search(r"(\d+)세트|승부치기", t)
        rd = re.search(r"(\d+)강|준결승|결승", t)
        if pair and number and rd:
            add(
                pair.groups(),
                int(number[1] or 5),
                {"video": e["id"], "start": 0, "end": e["duration"]},
                rd=int(rd[1] or (4 if rd[0] == "준결승" else 2)),
            )
    for e in json.loads((folder / "live.json").read_text()):
        f = folder / (e["id"] + ".txt")
        if "하림" not in e["title"] or not f.exists():
            continue
        chapters = re.findall(
            r"(?mi)^(\d+:[\d:]+)\s+(.+?) vs (.+?)\s*\((\d+)세트",
            f.read_text(encoding="utf8"),
        )
        for j, (at, a, b, n) in enumerate(chapters):
            end = clock(chapters[j + 1][0]) if j + 1 < len(chapters) else e["duration"]
            add(
                (a, b),
                int(n),
                {"video": e["id"], "start": clock(at), "end": end},
                table=e["title"].split()[0],
            )
    for g in matches:
        g["status"] = (
            "out"
            if g["out"]
            else "review"
            if g.get("conflict")
            or not all(s and 0 <= s["start"] < s["end"] for s in g["sets"])
            else "indexed"
        )
        if g["status"] == "indexed" and g["shootout"]:
            g["status"] = "shootout"
        if g["status"] == "review":
            print(g["code"], g["players"], g["table"], [bool(s) for s in g["sets"]])
    # Part 1 on T8 has the chapter list from another table. Boundaries below
    # fall in the breaks or before the first observed shot. Retain provenance.
    bounds = {
        "99822": [1830, 3420, 5340, 7099, 10800],
        "99830": [10800, 11899, 13020, 19750],
        "99832": [19790, 21510, 23096, 24494, 26030, 26983],
    }
    for g in matches:
        if g["code"] in bounds and g["status"] == "review":
            times = bounds[g["code"]]
            if len(times) != len(g["sets"]) + 1:
                raise ValueError("Stale T8 boundaries")
            g["sets"] = [
                {"video": "NNqiQThnWUg", "start": a, "end": b}
                for a, b in itertools.pairwise(times)
            ]
            g["note"] = "Estimated T8 boundaries from broadcast scoreboards"
            g["status"] = "shootout" if g["shootout"] else "indexed"
        if g["code"] == "99814" and g["sets"][-1] is None and all(g["sets"][:-1]):
            g["sets"][-2]["end"] = 15997
            g["sets"][-1] = {"video": "GfamU58XB_4", "start": 15997, "end": 20901}
            g["note"] = "Unchaptered shootout located from scoreboard"
            g["status"] = "shootout"
        if g["code"] == "99925":
            g["fullVideo"] = "u4iMFcv4RCo"
    return matches


def save(folder, matches):
    tmp = folder / "queue.tmp"
    tmp.write_text(json.dumps(matches, ensure_ascii=False, indent=2), encoding="utf8")
    tmp.replace(folder / "queue.json")
    with (folder / "harim-index.csv").open("w", encoding="utf-8-sig", newline="") as f:
        w = csv.writer(f)
        w.writerow(
            [
                "PSTCode",
                "Round",
                "Player A",
                "Player B",
                "Table",
                "Profile",
                "Status",
                "Shootout",
                "Official result",
                "Full broadcast",
                "Notes",
            ]
            + ["Set " + str(i) for i in range(1, 8)]
        )
        for g in matches:
            links = [
                f"https://www.youtube.com/watch?v={s['video']}&t={s['start']}s"
                if s
                else ""
                for s in g["sets"]
            ]
            w.writerow(
                [
                    g["code"],
                    g["round"],
                    *g["players"],
                    g["table"],
                    g["profile"],
                    g["status"],
                    g["shootout"],
                    "https://app.pbatour.org/mob/contest_new/admin/contest_result_setview.asp?TourCode=276&PSTCode="
                    + g["code"],
                    ("https://www.youtube.com/watch?v=" + g["fullVideo"])
                    if "fullVideo" in g
                    else "",
                    "In-play samples, verify chapter boundaries"
                    if g["status"] == "review"
                    else g.get("note", ""),
                    *links,
                    *[""] * (7 - len(links)),
                ]
            )


if __name__ == "__main__":
    import argparse

    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("folder", type=Path)
    parser.add_argument(
        "--sync", action="store_true", help="Refresh bracket and YouTube metadata"
    )
    args = parser.parse_args()
    args.folder.mkdir(exist_ok=True, parents=True)
    if args.sync:
        sync(args.folder)
    save(args.folder, build(args.folder))

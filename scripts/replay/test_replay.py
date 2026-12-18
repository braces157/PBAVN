"""Offline regression checks. Run with python -m unittest discover -s scripts/replay."""

import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

import numpy as np
from analyze import (
    align,
    carry_resting_ball,
    expected,
    motion,
    restore_lead_in,
    summarize,
    trace,
)
from scan import scan_part


def fixture():
    return {
        "code": "1",
        "sets": [
            {
                "setNo": 1,
                "players": [
                    {"name": "A", "points": 2, "innings": 1, "won": True},
                    {"name": "B", "points": 0, "innings": 0, "won": False},
                ],
                "turns": {
                    "players": ["A (First)", "B"],
                    "breaker": None,
                    "rows": [
                        {
                            "inning": 1,
                            "sides": [
                                {"onePoint": 0, "twoPoint": 1, "total": 2},
                                {"onePoint": 0, "twoPoint": 0, "total": 0},
                            ],
                        }
                    ],
                },
            }
        ],
    }


def track():
    a = np.tile(np.array([0, 1, 40, 110, 30, 50, 340, 200], float), (240, 1))
    a[:, 0] = np.arange(len(a)) / 15
    a[:, 4] += np.clip(np.arange(len(a)) - 75, 0, 20) * 9
    return a


class ReplayTests(unittest.TestCase):
    def test_centroid_evidence_for_near_rest_and_frozen_frames(self):
        from export import near_rest, precise_tail

        frames, _, _ = trace(track(), 75, "tv")
        shot = {"frames": frames, "flags": ["Cut or still moving"]}
        self.assertFalse(near_rest(shot))
        centers = np.asarray(frames[-10:], float)[:, 1:]
        shot["endCenters"] = centers.tolist()
        self.assertFalse(near_rest(shot))
        centers[:, 0] += np.linspace(-1, 0, len(centers))
        shot["endCenters"] = centers.tolist()
        self.assertTrue(near_rest(shot))
        centers[:, 0] += np.linspace(-3, 0, len(centers))
        shot["endCenters"] = centers.tolist()
        self.assertFalse(near_rest(shot))
        shot["endCenters"][2][3] = -1
        self.assertIsNone(precise_tail(shot))

    def test_refined_velocity_resists_one_biased_sample(self):
        from export import incoming

        frames = np.array(
            [[i * 67, 80, 90, 200 + i * 3, 120, 310, 230] for i in range(10)], float
        )
        frames[-1, 3] += 3
        velocity, _ = incoming(frames, 1, refined=True)
        np.testing.assert_allclose(velocity, [3000 / 67, 0])

    def test_long_roll_depends_on_speed_and_direction(self):
        from export import roll_legs

        start, target = np.array([400, 200]), np.array([495, 200])
        legs = roll_legs(start, target, (np.array([58.0, 0.0]), 0.3))
        self.assertEqual(len(legs), 1)
        self.assertGreater(legs[0][1], 3)
        for velocity in ([12.0, 0.0], [-58.0, 0.0], [0.0, 58.0], [180.0, 0.0]):
            self.assertIsNone(roll_legs(start, target, (np.array(velocity), 0.3)))

    def test_cushion_contact_and_obstructed_roll(self):
        from export import estimate_finish

        # A ball rolling toward the right cushion loses speed on rebound.
        frames = [
            [i * 67, 100, 200, 750 + 5 * max(i - 5, 0), 150, 600, 250]
            for i in range(45)
        ]
        shot = {
            "set": 1,
            "time": 10,
            "post": [1, 0],
            "frames": frames,
            "flags": ["Cut or still moving"],
        }
        following = {
            "set": 1,
            "time": 30,
            "scoreMatch": True,
            "postMatch": True,
            "observed": [1, 0, 1, 1],
            "flags": [],
            "frames": [[i * 67, 100, 200, 940, 150, 600, 250] for i in range(5)],
        }
        result = estimate_finish(shot, following)
        self.assertEqual(result[: len(frames)], frames)
        self.assertEqual(max(row[3] for row in result), 989)
        self.assertEqual(result[-1][1:], following["frames"][0][1:])
        self.assertTrue((np.diff(np.array(result)[:, 0]) > 0).all())
        # Both layouts are clear, but the red ball blocks the inferred path.
        for clip in (frames, following["frames"]):
            for row in clip:
                row[5:] = [982, 150]
        self.assertIsNone(estimate_finish(shot, following))

    def test_ambiguous_second_cushion_is_not_inferred(self):
        from export import roll_legs

        self.assertIsNone(
            roll_legs(
                np.array([251, 92]),
                np.array([656, 436]),
                (np.array([-264.0, 66.0]), 0.3),
            )
        )

    def test_prediction_is_separate_and_touches_both_cushions(self):
        from export import metrics, select

        # Heading into the top right corner at the cut in Jung vs Capak.
        xy = [
            (794, 150),
            (806, 143),
            (818, 137),
            (837, 127),
            (848, 121),
            (854, 118),
            (865, 112),
            (878, 105),
            (888, 100),
            (901, 93),
        ]
        frames = [
            [i * 67, 200, 250, 400 + max(0, i - 6) * 15, 150, 410, 380]
            for i in range(36)
        ]
        frames += [
            [(36 + i) * 67, 200, 250, x, y, 410, 380] for i, (x, y) in enumerate(xy)
        ]
        shot = {
            "set": 1,
            "inning": 1,
            "player": 1,
            "shot": 1,
            "run": 1,
            "twos": 0,
            "cue": 1,
            "time": 1,
            "scoreMatch": True,
            "postMatch": True,
            "observed": [0, 0],
            "post": [0, 1],
            "after": [0, 1],
            "flags": ["Cut or still moving"],
            "interpolated": False,
            "frames": frames,
            "endCenters": [f[1:] for f in frames[-10:]],
        }
        following = dict(
            shot,
            time=25,
            shot=2,
            observed=[0, 1],
            flags=[],
            frames=[[i * 67, 201, 250, 736, 96, 410, 380] for i in range(5)],
        )
        result = {
            "code": "1",
            "video": "u4iMFcv4RCo",
            "profile": "tv",
            "extra": [],
            "turns": [shot],
            "shots": [shot, following],
            "players": ["A", "B"],
            "totals": [[0, 1]],
        }
        public = select(result)
        item = public["shots"][0]
        self.assertNotIn("frames", item)
        self.assertEqual(item["partialFrames"], frames)
        self.assertEqual(metrics(result, public)["partial"], 1)
        predicted = item["predictedFrames"]
        self.assertEqual(predicted[-1][1:], item["nextLayout"])
        self.assertGreater(predicted[0][0], frames[-1][0])
        self.assertLess(
            next(i for i, f in enumerate(predicted) if f[3] == 989),
            next(i for i, f in enumerate(predicted) if f[4] == 11),
        )
        for change in (
            {"set": 2},
            {"time": 5},
            {"scoreMatch": False},
            {"carried": True},
        ):
            result["shots"][1] = dict(following, **change)
            self.assertNotIn("predictedFrames", select(result)["shots"][0])
        result["shots"][1] = following
        # The red ball would be in the path of the first rebound.
        for row in frames + following["frames"]:
            row[5:] = [970, 38]
        shot["endCenters"] = [f[1:] for f in frames[-10:]]
        self.assertNotIn("predictedFrames", select(result)["shots"][0])

    def test_estimate_finish_preserves_measurements_and_rejects_unsafe_finishes(self):
        from export import estimate_finish

        frames = [
            [i * 67, 100, 200, 200 + max(i - 5, 0), 150, 600, 250] for i in range(45)
        ]
        shot = {
            "set": 1,
            "time": 10,
            "post": [1, 0],
            "frames": frames,
            "flags": ["Cut or still moving"],
        }
        following = {
            "set": 1,
            "time": 30,
            "scoreMatch": True,
            "postMatch": True,
            "observed": [1, 0, 1, 1],
            "flags": [],
            "frames": [[i * 67, 100, 200, 247, 150, 600, 250] for i in range(5)],
        }
        result = estimate_finish(shot, following)
        self.assertEqual(result[: len(frames)], frames)
        self.assertEqual(result[-1][1:], following["frames"][0][1:])
        self.assertTrue((np.diff(np.array(result)[:, 0]) > 0).all())
        self.assertTrue((np.diff(np.array(result)[:, 3]) >= 0).all())
        self.assertLess(result[-1][0] - frames[-1][0], 1601)
        for change in (
            {"set": 2},
            {"scoreMatch": False},
            {"observed": [0, 0, 1, 1]},
            {"time": 13.2},
            {"carried": {"ball": 0}},
            {"flags": ["Ambiguous movement"]},
        ):
            self.assertIsNone(estimate_finish(shot, {**following, **change}))
        for target in (230, 260):
            far = [
                [t, x, y, target, *rest] for t, x, y, _, *rest in following["frames"]
            ]
            self.assertIsNone(estimate_finish(shot, {**following, "frames": far}))
        for clip in (frames, following["frames"]):
            for row in clip:
                row[5:] = [268, 150]
        self.assertIsNone(estimate_finish(shot, following))

    def test_hidden_ball_requires_three_confirming_observations(self):
        previous = {
            "set": 1,
            "time": 1,
            "flags": [],
            "postMatch": True,
            "post": [1, 0],
            "frames": [[i * 67, 52, 144, 39, 66, 443, 262] for i in range(14)],
        }
        shot = {
            "set": 1,
            "time": 20,
            "cue": 1,
            "scoreMatch": True,
            "observed": [1, 0, 1, 1],
        }
        clip = track()[:28].copy()
        clip[:25, 6:] = -1
        before = clip.copy()
        self.assertEqual(
            carry_resting_ball(previous, shot, clip, 6), {"ball": 2, "samples": 25}
        )
        np.testing.assert_allclose(clip[:25, 6:], track()[:25, 6:], atol=0.5)
        np.testing.assert_array_equal(clip[25:], before[25:])
        for change in (
            "two",
            "drift",
            "impact",
            "other",
            "cut",
            "cue",
            "set",
            "score",
            "moving",
        ):
            with self.subTest(change=change):
                x = before.copy()
                prev = {**previous}
                current = {**shot}
                if change == "two":
                    x[-1, 6:] = -1
                elif change == "drift":
                    x[-3:, 6] += 30
                elif change == "impact":
                    x[7, 4:6] = [130, 100]
                    x[8, 4:6] = [220, 150]
                    x[9, 4:6] = [285, 200]
                    x[10:, 4:6] = [395, 200]
                elif change == "other":
                    x[:4, 2] += 20
                elif change == "cut":
                    x[10, 1] = 0
                elif change == "cue":
                    x = track()[:28].copy()
                    x[:25, 4:6] = -1
                elif change == "set":
                    current["set"] = 2
                elif change == "score":
                    prev["post"] = [0, 0]
                elif change == "moving":
                    prev["flags"] = ["Cut or still moving"]
                original = x.copy()
                self.assertIsNone(carry_resting_ball(prev, current, x, 6))
                np.testing.assert_array_equal(x, original)

    def test_overhead_lead_in_must_join_live_play(self):
        data = track()
        data[:30, 1] = 2
        data[50:56, 1] = 2
        data[56, 1] = 0
        data[80:86, 1] = 2
        restore_lead_in(data)
        self.assertTrue((data[:24, 2:] == -1).all())
        self.assertTrue((data[24:30, 1] == 1).all())
        self.assertTrue((data[50:56, 2:] == -1).all())
        self.assertTrue((data[80:86, 2:] == -1).all())

    def test_tv_blur_and_thin_cue(self):
        import cv2 as cv
        from scan import locate

        table = np.full((381, 768, 3), (201, 137, 47), np.uint8)
        cv.line(table, (90, 130), (270, 160), (230, 240, 245), 3)
        cv.ellipse(table, (350, 160), (23, 7), 0, 0, 360, (200, 182, 142), -1)
        cv.ellipse(table, (430, 200), (20, 6), 0, 0, 360, (144, 150, 169), -1)
        cv.ellipse(table, (600, 250), (16, 6), 0, 0, 360, (130, 92, 144), -1)
        np.testing.assert_allclose(
            locate(table, "tv"), [430, 200, 350, 160, 600, 250], atol=1
        )

    def test_tv_centers_reject_flat_cloth_and_absent_ball(self):
        import cv2 as cv
        from scan import tv_centers

        image = np.full((720, 1280, 3), (201, 137, 47), np.uint8)
        cv.circle(image, (353, 210), 8, (30, 160, 250), -1)
        xy = tv_centers(image, [102, 79, 300, 200, -1, -1])
        np.testing.assert_allclose(
            xy[:2], [100.5 * 1000 / 768, 80.5 * 500 / 381], atol=0.1
        )
        np.testing.assert_array_equal(xy[2:], [-1] * 4)

    def test_tv_prefers_blurred_ball_over_diagonal_cue_fragment(self):
        import cv2 as cv
        from scan import locate

        table = np.full((381, 768, 3), (201, 137, 47), np.uint8)
        cv.ellipse(table, (182, 105), (6, 15), 0, 0, 360, (182, 200, 193), -1)
        cv.line(table, (225, 153), (232, 171), (209, 191, 179), 6)
        np.testing.assert_allclose(locate(table, "tv")[2:4], [182, 105], atol=1)

    def test_tv_ignores_isolated_shaft_highlight_when_ball_is_hidden(self):
        import cv2 as cv
        from scan import locate

        table = np.full((381, 768, 3), (201, 137, 47), np.uint8)
        cv.line(table, (125, 110), (167, 139), (210, 222, 221), 6)
        cv.line(table, (172, 142), (215, 172), (210, 222, 221), 4)
        np.testing.assert_array_equal(locate(table, "tv")[2:4], [-1, -1])
        cv.circle(table, (255, 198), 8, (185, 244, 252), -1)
        np.testing.assert_allclose(locate(table, "tv")[2:4], [255, 198], atol=1)

    def test_tv_bright_caption_needs_live_score_boxes_and_overhead_rails(self):
        from scan import tv_live

        image = np.zeros((720, 1280, 3), np.uint8)
        image[570:585, 60:260] = (20, 175, 205)
        image[[118, 521], 270:1000] = (180, 140, 20)
        image[[103, 535], 270:1000] = (100, 140, 170)
        self.assertEqual(tv_live(image), 2)
        image[595:620, 281:308] = 255
        self.assertEqual(tv_live(image), 2)
        image[625:651, 281:308] = (0, 240, 255)
        self.assertEqual(tv_live(image), 1)
        image[118] = 0
        self.assertEqual(tv_live(image), 0)

    def test_blurred_white_departure_is_not_the_aligned_cue(self):
        import cv2 as cv
        from scan import locate

        table = np.full((381, 768, 3), (201, 137, 47), np.uint8)
        cv.line(table, (125, 110), (167, 139), (204, 185, 146), 6)
        cv.line(table, (172, 142), (215, 172), (210, 222, 221), 4)
        np.testing.assert_allclose(locate(table, "tv")[2:4], [146, 125], atol=1)

    def test_tv_keeps_narrow_ivory_ball_when_glove_enters(self):
        import cv2 as cv
        from scan import locate

        table = np.full((381, 768, 3), (201, 137, 47), np.uint8)
        cv.ellipse(table, (454, 338), (4, 7), 0, 0, 360, (195, 250, 252), -1)
        cv.ellipse(table, (687, 372), (11, 8), 0, 0, 360, (232, 236, 234), -1)
        np.testing.assert_allclose(locate(table, "tv")[2:4], [454, 338], atol=1)

    def test_partial_trace_stops_before_gap_and_never_counts_as_complete(self):
        from export import metrics, select

        data = track()
        times = np.arange(0, 16, 0.5)
        boards = np.tile([0, 0, 1, 1], (len(times), 1))
        boards[times >= 8, 0] = 2
        result = summarize(fixture(), data, times, boards, "tv", [0], "u4iMFcv4RCo")
        shot = result["shots"][0]
        shot["flags"] = ["Cut or still moving", "Tracking gap"]
        shot["frames"].extend(
            [
                [j * 67, 40, 110, 210, 50, 340, 200]
                for j in range(len(shot["frames"]), 65)
            ]
        )
        shot["frames"][45][1] = -1
        public = select(result)
        self.assertEqual(len(public["shots"][0]["partialFrames"]), 45)
        self.assertNotIn("frames", public["shots"][0])
        self.assertFalse(metrics(result, public)["complete"])
        shot["flags"].append("Check cue ball")
        self.assertNotIn("partialFrames", select(result)["shots"][0])

    def test_short_glove_excursion_is_not_a_cushion_rebound(self):
        from views import clean

        points = np.tile([[[40.0, 40.0], [120.0, 70.0], [310.0, 135.0]]], (7, 1, 1))
        points[:, 0, 0] = [50, 35, 20, 5, 20, 35, 50]
        points[3, 1, 0] += 19
        result = clean(points)
        np.testing.assert_array_equal(result[:, 0], points[:, 0])
        np.testing.assert_array_equal(result[3, 1], [-1, -1])

    def test_fast_return_from_cushion_preserves_both_samples(self):
        from views import clean

        path = [[113, 81], [109, 65], [102, 11.5], [103, 30], [103, 65], [104, 100]]
        points = np.tile(np.array(path, dtype=float)[:, None, :], (1, 3, 1))
        points[:, 1, 1] += 80  # The same reversal in mid-table is suspect.
        points[0, 2] = points[1, 2]  # No approach to the rail.
        result = clean(points)
        np.testing.assert_array_equal(result[:, 0], points[:, 0])
        np.testing.assert_array_equal(result[2:4, 1:], -1)

    def test_multi_cache_requires_both_live_cameras(self):
        from scan import VERSION, cached

        with tempfile.TemporaryDirectory() as tmp:
            path = Path(tmp) / "data.npz"
            key = VERSION + ":multi:test"
            payload = {"data": track(), "boards": [0], "stamps": [0], "key": key}
            np.savez(path, **payload)
            self.assertFalse(cached(path, key))
            np.savez(path, live=np.zeros((len(track()), 12)), **payload)
            self.assertTrue(cached(path, key))

    def test_incomplete_paths_cannot_mark_a_match_complete(self):
        from export import metrics, select

        times = np.arange(0, 16, 0.5)
        boards = np.tile([0, 0, 1, 1], (len(times), 1))
        boards[times >= 8, 0] = 2
        result = summarize(fixture(), track(), times, boards, "tv", [0], "u4iMFcv4RCo")
        self.assertTrue(metrics(result, select(result))["complete"])
        result["shots"][0]["flags"] = ["Tracking gap"]
        counts = metrics(result, select(result))
        self.assertEqual(counts["matched"], 1)
        self.assertEqual(counts["completeInnings"], 0)
        self.assertFalse(counts["complete"])

    def test_missing_zero_score_inning_rejected(self):
        card = fixture()
        card["sets"][0]["players"][0]["innings"] = 2
        with self.assertRaisesRegex(ValueError, "official inning"):
            expected(card)

    def test_registration_requires_matching_motion_and_recovers_freeze(self):
        from views import combine

        raw = np.tile([0.0, 1, 40, 110, 30, 50, 340, 200], (500, 1))
        raw[:, 0] = np.arange(500) / 15
        raw[:, 4] += np.clip(np.arange(500) - 165, 0, 45) * 6
        views = np.full((500, 2, 3, 2), -1.0)
        views[:-147, 0] = raw[147:, 2:].reshape(-1, 3, 2)
        views[:, 1] = raw[0, 2:].reshape(3, 2)
        frozen = raw.copy()
        frozen[182:191, 4] = frozen[181, 4]
        clip, idx, used, support = combine(frozen, views, 165)
        self.assertEqual(support, 1)
        self.assertTrue(used[idx + 17 : idx + 26, 1].all())
        np.testing.assert_array_equal(clip[idx : idx + 45], raw[165:210])
        views[:] = raw[0, 2:].reshape(3, 2)
        self.assertEqual(combine(frozen, views, 165)[-1], 0)

    def test_straightening_preserves_rebound_and_clock(self):
        from views import straighten

        frames = [
            [0, 10, 50, 100, 50, 250, 100],
            [67, 20, 28, 100, 50, 250, 100],
            [133, 30, 10, 100, 50, 250, 100],
            [200, 40, 31, 100, 50, 250, 100],
            [267, 50, 50, 100, 50, 250, 100],
        ]
        result = straighten(frames)
        self.assertEqual(result[::2], frames[::2])
        self.assertEqual([r[0] for r in result], [r[0] for r in frames])
        self.assertNotEqual(result[1], frames[1])

    def test_cut_needs_stable_matching_next_layout(self):
        from export import path_ok

        frames, _, _ = trace(track(), 75, "tv")
        shot = {
            "flags": ["Cut or still moving"],
            "frames": frames,
            "set": 1,
            "time": 12,
            "post": [1, 0],
        }
        following = {
            "flags": [],
            "frames": [[j * 67, *frames[-1][1:]] for j in range(5)],
            "set": 1,
            "time": 40,
            "scoreMatch": True,
            "postMatch": True,
            "observed": [1, 0, 1, 1],
        }
        self.assertFalse(path_ok(shot))
        self.assertTrue(path_ok(shot, following))
        self.assertFalse(path_ok(shot, {**following, "set": 2}))
        self.assertFalse(path_ok(shot, {**following, "time": 13}))
        following["frames"][0][1] += 9
        self.assertFalse(path_ok(shot, following))

    def test_last_turn_and_two_pointer(self):
        events = expected(fixture())
        self.assertEqual(len(events), 1)
        self.assertEqual(events[0]["after"], [2, 0])
        self.assertEqual(events[0]["cue"], 1)

    def test_score_conflict(self):
        card = fixture()
        card["sets"][0]["turns"]["rows"][0]["sides"][0]["total"] = 0
        with self.assertRaises(ValueError):
            expected(card)

    def test_winning_bank_capped(self):
        card = fixture()
        card["sets"][0]["players"][0]["points"] = 1
        card["sets"][0]["turns"]["rows"][0]["sides"][0]["total"] = 1
        self.assertEqual(expected(card)[0]["after"], [1, 0])

    def test_duplicate_and_missing(self):
        e = expected(fixture())
        o = {"observed": [0, 0, 1, 1], "ball": 1}
        self.assertEqual(align(e, [o, o]), ([o], [o]))
        self.assertEqual(align(e, []), ([None], []))

    def test_actual_score_reading_required(self):
        data = track()
        self.assertEqual(len(motion(data, "tv")), 1)
        times = np.arange(0, 16, 0.5)
        boards = np.tile([0, 0, 1, 1], (len(times), 1))
        for value in (1, 2):
            boards[times >= 8, 0] = value
            result = summarize(fixture(), data, times, boards, "tv", [0], "example")
            self.assertEqual(result["turns"][0]["scoreMatch"], value == 2)

    def test_cut_and_gap(self):
        a = track()
        a[78:83, 4:6] = -1
        a[90:, 1] = 0
        frames, flags, _ = trace(a, 75, "tv")
        self.assertIn("Tracking gap", flags)
        self.assertIn("Cut or still moving", flags)
        self.assertLess(frames[-1][0], 1500)

    def test_resume_and_invalid_cache(self):
        with tempfile.TemporaryDirectory() as tmp:
            src = Path(tmp) / "x.ts"
            src.touch()
            out = Path(tmp) / "state.npz"
            job = src, "tv", 0, 1, 0, out
            with patch(
                "scan.extract",
                return_value={
                    "data": track(),
                    "boards": [0],
                    "stamps": [0],
                    "centers": np.zeros((len(track()), 6)),
                },
            ) as extract:
                self.assertTrue(scan_part(job))
                self.assertFalse(scan_part(job))
                out.write_bytes(b"broken")
                self.assertTrue(scan_part(job))
                self.assertEqual(extract.call_count, 2)


class AutomationTests(unittest.TestCase):
    def test_interrupted_worker_and_reentry(self):
        from worker import exclusive

        with tempfile.TemporaryDirectory() as temp:
            folder = Path(temp)
            with exclusive(folder) as first, exclusive(folder) as second:
                self.assertTrue(first)
                self.assertFalse(second)
            with exclusive(folder) as retry:
                self.assertTrue(retry)

    def test_reject_unconfirmed_turn_and_keep_video_for_cut(self):
        from export import select

        data = track()
        times = np.arange(0, 16, 0.5)
        boards = np.tile([0, 0, 1, 1], (len(times), 1))
        boards[times >= 8, 0] = 2
        result = summarize(fixture(), data, times, boards, "tv", [0], "u4iMFcv4RCo")
        self.assertIn("frames", select(result)["shots"][0])
        result["shots"][0]["flags"] = ["Cut or still moving"]
        self.assertNotIn("frames", select(result)["shots"][0])
        result["turns"][0]["scoreMatch"] = False
        self.assertEqual(select(result)["shots"], [])

    def test_camera_calibration(self):
        import cv2 as cv
        from scan import CORNERS, transform

        for camera, corners in CORNERS.items():
            actual = cv.perspectiveTransform(np.float32([corners]), transform(camera))
            np.testing.assert_allclose(
                actual[0], [[0, 0], [500, 0], [500, 249], [0, 249]], atol=0.01
            )

    def test_regulation_excludes_shootout_and_links_video(self):
        import json

        from run import process

        with tempfile.TemporaryDirectory() as tmp:
            folder = Path(tmp)
            card = fixture()
            card["sets"][0]["gameType"] = "GP15"
            card["sets"].append({"setNo": 2, "gameType": "GP99"})
            (folder / "1.json").write_text(json.dumps(card))
            source = {"video": "u4iMFcv4RCo", "start": 0, "end": 16}
            shoot = {"video": "Izan-1do2Tk", "start": 0, "end": 240}
            game = {
                "sets": [source, shoot],
                "profile": "tv",
                "table": "T1",
                "code": "1",
                "shootout": True,
            }
            times = np.arange(0, 16, 0.5)
            boards = np.tile([0, 0, 1, 1], (len(times), 1))
            boards[times >= 8, 0] = 2
            with (
                patch("run.scan_remote", return_value=[]) as remote,
                patch("run.load", return_value=(track(), times, boards)),
            ):
                result = process(game, folder, None, True)
            self.assertEqual(result["shootout"], shoot)
            self.assertEqual(len(result["shots"]), 1)
            self.assertEqual(remote.call_count, 1)

    def test_failure_does_not_block_next_job_or_duplicate_success(self):
        import json
        from types import SimpleNamespace
        from unittest.mock import Mock

        from run import write
        from worker import batch

        with tempfile.TemporaryDirectory() as tmp:
            folder = Path(tmp)
            games = [
                {
                    "code": str(i),
                    "round": 2,
                    "profile": "tv",
                    "out": False,
                    "status": "indexed",
                }
                for i in [1, 2]
            ]
            (folder / "queue.json").write_text(json.dumps(games))
            args = SimpleNamespace(
                folder=folder,
                workers=1,
                scheduled=True,
                minutes=0,
                force=False,
                codes=None,
                fetch=False,
            )
            process = Mock(side_effect=[OSError("offline"), {"code": "2"}])

            def export(result):
                (folder / "2.json.gz").touch()
                return {"complete": True, "matched": 1, "turns": 1, "linked": 1}

            disk = SimpleNamespace(free=10 * 1024**3)
            with patch("worker.APP_DATA", folder), patch("worker.export", export), patch(
                "worker.shutil.disk_usage", return_value=disk
            ):
                self.assertEqual(batch(args, process, write, Mock()), 1)
                self.assertEqual(batch(args, process, write, Mock()), 0)
            self.assertEqual(process.call_count, 2)
            state = json.loads((folder / "status.json").read_text())
            self.assertEqual(state["counts"], {"failed": 1, "processed": 1})
            self.assertIsNone(state["active"])

    def test_carry_never_overwrites_off_anchor_observation(self):
        previous = {
            "set": 1,
            "time": 1,
            "flags": [],
            "postMatch": True,
            "post": [1, 0],
            "frames": [[i * 67, 52, 144, 39, 66, 443, 262] for i in range(14)],
        }
        shot = {
            "set": 1,
            "time": 20,
            "cue": 1,
            "scoreMatch": True,
            "observed": [1, 0, 1, 1],
        }
        clip = track()[:30].copy()
        clip[:25, 6:] = -1
        # One observed off-anchor frame before three near-anchor frames.
        clip[25, 6:] = clip[25, 6:] + 30
        original = clip.copy()
        self.assertIsNone(carry_resting_ball(previous, shot, clip, 6))
        np.testing.assert_array_equal(clip, original)

    def test_carry_allows_anchor_peek_and_flicker_without_overwriting(self):
        previous = {
            "set": 1,
            "time": 1,
            "flags": [],
            "postMatch": True,
            "post": [1, 0],
            "frames": [[i * 67, 52, 144, 39, 66, 443, 262] for i in range(14)],
        }
        shot = {
            "set": 1,
            "time": 20,
            "cue": 1,
            "scoreMatch": True,
            "observed": [1, 0, 1, 1],
        }
        clip = track()[:30].copy()
        peek = clip[25, 6:].copy()
        clip[:26, 6:] = -1
        # Ball peeks near the anchor at frame 24, flickers missing at 25, then confirms at 26..28.
        clip[24, 6:] = peek
        clip[25, 6:] = -1
        self.assertEqual(
            carry_resting_ball(previous, shot, clip, 6), {"ball": 2, "samples": 25}
        )
        np.testing.assert_array_equal(clip[24, 6:], peek)
        np.testing.assert_allclose(clip[25, 6:], peek, atol=0.5)

    def test_carry_stops_after_visible_departure_from_anchor(self):
        previous = {
            "set": 1,
            "time": 1,
            "flags": [],
            "postMatch": True,
            "post": [1, 0],
            "frames": [[i * 67, 52, 144, 39, 66, 443, 262] for i in range(14)],
        }
        shot = {
            "set": 1,
            "time": 20,
            "cue": 1,
            "scoreMatch": True,
            "observed": [1, 0, 1, 1],
        }
        clip = track()[:20].copy()
        anchor = clip[0, 6:].copy()
        # First gap confirms at anchor (frames 2..4), ball visibly leaves (frame 5),
        # then hides again (frames 6..8) and returns near old anchor (frames 9..11).
        clip[:2, 6:] = -1
        clip[5, 6:] = anchor + 30
        clip[6:9, 6:] = -1
        self.assertEqual(
            carry_resting_ball(previous, shot, clip, 6), {"ball": 2, "samples": 2}
        )
        self.assertTrue((clip[6:9, 6:] < 0).all())

    def test_motion_splits_only_after_uninterrupted_visible_rest(self):
        def make_shot_track(gap_at=None, cut_between=False):
            n = 260
            tr = np.zeros((n, 8))
            tr[:, 0] = np.arange(n) * (1 / 15)
            tr[:, 1] = 1
            tr[:, 2:] = [100, 100, 300, 200, 500, 300]
            # First sustained motion burst starting around frame 10 (~0.7s).
            for k in range(16):
                tr[10 + k, 2] = 100 + 25 * k
            tr[26:, 2] = 100 + 25 * 15
            # Second sustained motion burst starting around frame 190 (~12.7s, 12s after first).
            for k in range(16):
                tr[190 + k, 4] = 300 + 25 * k
            tr[206:, 4] = 300 + 25 * 15
            if gap_at is not None:
                tr[gap_at : gap_at + 12, 2:] = -1
            if cut_between:
                tr[100:115, 1] = 0
                tr[100:115, 2:] = -1
            return tr

        # Continuous live view with a full visible rest emits both shots.
        self.assertEqual(len(motion(make_shot_track(), "tv")), 2)
        # A camera cut between the two bursts keeps them suppressed by the 16s guard.
        self.assertEqual(len(motion(make_shot_track(cut_between=True), "tv")), 1)
        # Missing balls right before the second burst must not qualify as a clean lead-in.
        self.assertEqual(len(motion(make_shot_track(gap_at=180), "tv")), 1)

    def test_observe_votes_on_complete_tuples(self):
        from analyze import observe

        clip = np.zeros((30, 8))
        clip[:, 0] = np.arange(30) * 0.067
        clip[:, 1] = 1
        clip[:, 2:] = [100, 100, 200, 200, 300, 300]
        times = np.array([0.0, 0.2, 0.4, 0.6])
        boards = np.array([[0, 1, 1, 1], [1, 0, 1, 1], [0, 1, 1, 1], [1, 0, 1, 1]])
        with patch("analyze.motion", return_value=[(10, 0)]):
            obs = observe(clip, times, boards, "tv", [0])
        self.assertIn(obs[0]["observed"], ([0, 1, 1, 1], [1, 0, 1, 1]))

    def test_valid_motion_enforces_duration_and_length_limits(self):
        from export import valid_motion

        base = [[i * 70, 50, 50, 200 + i, 300, 500, 200] for i in range(303)]
        self.assertFalse(valid_motion(base))
        short = [[i * 67, 50, 50, 200 + i, 300, 500, 200] for i in range(311)]
        self.assertFalse(valid_motion(short))
        ok = [[i * 67, 50, 50, 200 + i, 300, 500, 200] for i in range(60)]
        self.assertTrue(valid_motion(ok))

    def test_worker_keeps_result_revision_separate_from_failed_attempt(self):
        import json
        from types import SimpleNamespace
        from unittest.mock import Mock
        from run import write
        from worker import batch

        with tempfile.TemporaryDirectory() as tmp:
            folder = Path(tmp)
            game = {
                "code": "1",
                "profile": "tv",
                "round": 1,
                "out": False,
                "status": "indexed",
            }
            (folder / "queue.json").write_text(json.dumps([game]))
            (folder / "results").mkdir()
            (folder / "results" / "1.json").write_text(json.dumps({"code": "1", "v": 1}))
            (folder / "status.json").write_text(
                json.dumps(
                    {
                        "matches": {
                            "1": {
                                "status": "processed",
                                "revision": "old",
                                "resultRevision": "old",
                            }
                        }
                    }
                )
            )
            args = SimpleNamespace(
                folder=folder,
                workers=1,
                scheduled=False,
                minutes=0,
                force=False,
                codes=None,
                fetch=False,
            )
            disk = SimpleNamespace(free=10 * 1024**3)
            def export(result):
                (folder / "1.json.gz").touch()
                return {"complete": True, "matched": 1, "turns": 1, "linked": 1}

            # First run fails during process; V1 on disk must NOT be marked as V2.
            with patch("worker.APP_DATA", folder), patch("worker.export", export), patch(
                "worker.shutil.disk_usage", return_value=disk
            ):
                process = Mock(side_effect=OSError("boom"))
                self.assertEqual(batch(args, process, write, Mock()), 1)
                state = json.loads((folder / "status.json").read_text())
                self.assertEqual(state["matches"]["1"]["resultRevision"], "old")
                self.assertNotEqual(
                    state["matches"]["1"]["revision"],
                    state["matches"]["1"]["resultRevision"],
                )
                # Retry must rebuild instead of reusing V1.
                process = Mock(return_value={"code": "1", "v": 2})
                self.assertEqual(batch(args, process, write, Mock()), 0)
                self.assertEqual(process.call_count, 1)
                saved = json.loads((folder / "results" / "1.json").read_text())
                self.assertEqual(saved["v"], 2)

    def test_template_coverage(self):
        from overlay import templates

        for profile in ("tv", "multi"):
            for _, labels in templates(profile):
                self.assertEqual(set(labels.tolist()), set(range(10)))

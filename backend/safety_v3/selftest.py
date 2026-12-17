# -*- coding: utf-8 -*-
"""四项连续行为能力的逻辑自测。

用合成数据验证代码逻辑（滑窗、状态机、越界、倒地判据、冲突判据），
不加载真实模型、不评估精度。真实精度需现场标注视频另行验证，见 LIMITS.md。
"""
import unittest

import events
import tracking
import fall
import fight
import config


def _person(kpts, conf=0.9, bbox=(0.35, 0.1, 0.65, 0.9)):
    return dict(bbox=list(bbox), kpts=[list(p) for p in kpts], conf=[conf] * 17)


def _standing_kpts():
    # 站立：躯干竖直，头在上
    return [
        (0.50, 0.15), (0.48, 0.13), (0.52, 0.13), (0.46, 0.16), (0.54, 0.16),
        (0.40, 0.30), (0.60, 0.30), (0.35, 0.42), (0.65, 0.42), (0.32, 0.55), (0.68, 0.55),
        (0.42, 0.55), (0.58, 0.55), (0.42, 0.72), (0.58, 0.72), (0.42, 0.88), (0.58, 0.88),
    ]


def _fallen_kpts():
    # 横躺：肩髋同高，躯干水平，头在左侧
    return [
        (0.20, 0.72), (0.18, 0.70), (0.22, 0.70), (0.16, 0.72), (0.24, 0.72),
        (0.32, 0.70), (0.36, 0.70), (0.28, 0.70), (0.40, 0.70), (0.26, 0.70), (0.42, 0.70),
        (0.60, 0.70), (0.64, 0.70), (0.60, 0.72), (0.64, 0.72), (0.60, 0.74), (0.64, 0.74),
    ]


class TestEvents(unittest.TestCase):
    def _spec(self):
        return events.EventSpec(window=3.0, min_frames=2, min_duration=1.0, cooldown=10.0)

    def test_sliding_window_and_duration(self):
        tr = events.EventTracker({"x": self._spec()})
        # 单帧满足不足以立项（min_frames=2）
        tr.observe("x", 1.0, True)
        self.assertEqual(tr.state["x"], "idle")
        # 第二帧满足进入 pending
        tr.observe("x", 1.5, True)
        self.assertEqual(tr.state["x"], "pending")
        # 未达到最短持续，不触发
        self.assertEqual(tr.poll(1.6), [])
        # 达到 1 秒持续，触发
        tr.observe("x", 2.6, True)
        got = tr.poll(2.7)
        self.assertEqual([e.name for e in got], ["x"])

    def test_cooldown(self):
        tr = events.EventTracker({"x": self._spec()})
        # 首次触发（satisfied_since=0.5，1.6 时持续 1.1s 达标）
        tr.observe("x", 0.0, True)
        tr.observe("x", 0.5, True)
        tr.observe("x", 1.6, True)
        self.assertEqual(len(tr.poll(1.7)), 1)
        # 冷却期内（cooldown=10s）即使满足也不触发
        tr.observe("x", 3.0, True)
        tr.observe("x", 3.5, True)
        tr.observe("x", 4.2, True)
        self.assertEqual(tr.poll(4.3), [])
        # 冷却过后可再次触发
        tr.observe("x", 12.0, True)
        tr.observe("x", 12.5, True)
        tr.observe("x", 13.6, True)
        self.assertEqual(len(tr.poll(13.7)), 1)

    def test_interrupted(self):
        tr = events.EventTracker({"x": self._spec()})
        tr.observe("x", 0.0, True)
        tr.observe("x", 0.5, True)  # 满足，进入 pending
        self.assertEqual(tr.state["x"], "pending")
        # 时间推进使 True 帧滑出窗口，新帧为 False -> 满足消失，回到 idle
        tr.observe("x", 4.0, False)
        self.assertEqual(tr.state["x"], "idle")
        self.assertEqual(tr.poll(4.1), [])


class TestTracking(unittest.TestCase):
    def test_iou_association(self):
        trk = tracking.IoUTracker(iou_threshold=0.3, max_age=30, min_hits=1)
        t0 = trk.update([(0.4, 0.4, 0.6, 0.6)], 0.0)
        t1 = trk.update([(0.41, 0.41, 0.61, 0.61)], 0.1)
        self.assertEqual(len(t0), 1)
        self.assertEqual(len(t1), 1)
        self.assertEqual(t0[0].id, t1[0].id)
        self.assertEqual(t1[0].hits, 2)

    def test_intrusion_enter_dwell_exit(self):
        roi = (0.0, 0.0, 0.5, 1.0)
        mon = tracking.IntrusionMonitor(roi, dwell_s=2.0)
        # 构造一个进入 ROI 并停留的 track
        tr = tracking.Track(id=0, bbox=(0.4, 0.4, 0.5, 0.6), started_at=0.0, last_seen=0.0)
        tr.hits = 5
        evs = mon.update([tr], 0.0)
        self.assertTrue(any(e["type"] == "enter" for e in evs))
        # 停留超过 2 秒
        evs = mon.update([tr], 2.5)
        self.assertTrue(any(e["type"] == "dwell" for e in evs))
        # 移出 ROI
        tr.bbox = (0.6, 0.4, 0.7, 0.6)
        evs = mon.update([tr], 3.0)
        self.assertTrue(any(e["type"] == "exit" for e in evs))

    def test_wrong_way(self):
        roi = (0.0, 0.0, 0.5, 1.0)
        mon = tracking.IntrusionMonitor(roi, dwell_s=99.0, allowed_dir=(1.0, 0.0))
        tr = tracking.Track(id=0, bbox=(0.4, 0.4, 0.5, 0.6), started_at=0.0, last_seen=0.0)
        tr.hits = 5
        mon.update([tr], 0.0)  # enter，记录 entry 点
        # 向左移动，与允许方向 (1,0) 相反 -> 逆行
        tr.bbox = (0.2, 0.4, 0.3, 0.6)
        evs = mon.update([tr], 0.5)
        self.assertTrue(any(e["type"] == "wrong_way" for e in evs))


class TestFall(unittest.TestCase):
    def _cfg(self):
        return config.CONFIG["fall"]

    def test_standing_not_fallen(self):
        r = fall.fall_scores(_standing_kpts(), [0.9] * 17, (0.35, 0.1, 0.65, 0.9), self._cfg())
        self.assertTrue(r["reliable"])
        self.assertFalse(r["fallen"], r["reasons"])

    def test_fallen_detected(self):
        r = fall.fall_scores(_fallen_kpts(), [0.9] * 17, (0.15, 0.65, 0.75, 0.9), self._cfg())
        self.assertTrue(r["reliable"])
        self.assertTrue(r["fallen"], r["reasons"])

    def test_low_conf_unreliable(self):
        r = fall.fall_scores(_fallen_kpts(), [0.1] * 17, (0.15, 0.65, 0.75, 0.9), self._cfg())
        self.assertFalse(r["reliable"])
        self.assertFalse(r["fallen"])


class TestFight(unittest.TestCase):
    def _cfg(self):
        return config.CONFIG["fight"]

    def test_single_person_no_conflict(self):
        persons = [_person(_standing_kpts())]
        c, _, _ = fight.frame_conflict(persons, self._cfg())
        self.assertFalse(c)

    def test_two_apart_no_conflict(self):
        p1 = _person(_standing_kpts(), bbox=(0.1, 0.1, 0.3, 0.5))
        p2 = _person(_standing_kpts(), bbox=(0.6, 0.1, 0.8, 0.5))
        c, _, _ = fight.frame_conflict([p1, p2], self._cfg())
        self.assertFalse(c)

    def test_two_overlap_conflict(self):
        p1 = _person(_standing_kpts(), bbox=(0.3, 0.1, 0.6, 0.9))
        p2 = _person(_standing_kpts(), bbox=(0.35, 0.1, 0.65, 0.9))
        c, reason, pairs = fight.frame_conflict([p1, p2], self._cfg())
        self.assertTrue(c)
        self.assertTrue(pairs)


if __name__ == "__main__":
    unittest.main(verbosity=2)

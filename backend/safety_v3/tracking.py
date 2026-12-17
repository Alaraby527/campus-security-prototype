# -*- coding: utf-8 -*-
"""车辆越界追踪：轻量 IoU 跟踪器 + 禁行区越界/停留/逆行判定。

不依赖 ByteTrack/lap，用相邻帧 IoU 关联实现多目标跟踪，便于在 CPU-only 的最小
演示环境中运行。坐标统一为归一化 xyxy [x1,y1,x2,y2]，时间用 time.monotonic() 秒。
"""
from collections import deque
from dataclasses import dataclass, field
from typing import List, Optional, Sequence, Tuple

Box = Tuple[float, float, float, float]


def iou(a: Box, b: Box) -> float:
    x1, y1, x2, y2 = a
    u1, v1, u2, v2 = b
    ix = max(0.0, min(x2, u2) - max(x1, u1))
    iy = max(0.0, min(y2, v2) - max(y1, v1))
    inter = ix * iy
    union = (x2 - x1) * (y2 - y1) + (u2 - u1) * (v2 - v1) - inter
    return inter / union if union > 1e-9 else 0.0


def center(b: Box) -> Tuple[float, float]:
    return ((b[0] + b[2]) / 2.0, (b[1] + b[3]) / 2.0)


def bottom(b: Box) -> Tuple[float, float]:
    # 与 policy.py 一致，用底边中点代表目标位置（用于 ROI 计数）
    return ((b[0] + b[2]) / 2.0, b[3])


@dataclass
class Track:
    id: int
    bbox: Box
    started_at: float
    last_seen: float
    hits: int = 1
    age: int = 0  # 连续未匹配帧数
    history: deque = field(default_factory=lambda: deque(maxlen=60))  # (t, bbox)


class IoUTracker:
    """简化 SORT：相邻帧 IoU 贪心关联 + 轨迹生命周期管理。"""

    def __init__(self, iou_threshold: float = 0.3, max_age: int = 30, min_hits: int = 3):
        self.iou_threshold = iou_threshold
        self.max_age = max_age
        self.min_hits = min_hits
        self.tracks: List[Track] = []
        self._next_id = 0

    def update(self, boxes: Sequence[Box], t: float) -> List[Track]:
        # 贪心关联：按 IoU 从高到低匹配
        unmatched = list(range(len(boxes)))
        for tr in self.tracks:
            tr.age += 1
        matched: List[Optional[int]] = [None] * len(boxes)
        pairs = []
        for ti, tr in enumerate(self.tracks):
            for bi in unmatched:
                pairs.append((iou(tr.bbox, boxes[bi]), ti, bi))
        pairs.sort(reverse=True)
        used_tracks = set()
        for score, ti, bi in pairs:
            if score < self.iou_threshold or bi not in unmatched or ti in used_tracks:
                continue
            tr = self.tracks[ti]
            tr.bbox = boxes[bi]
            tr.last_seen = t
            tr.hits += 1
            tr.age = 0
            tr.history.append((t, boxes[bi]))
            matched[bi] = ti
            unmatched.remove(bi)
            used_tracks.add(ti)

        # 新目标
        for bi in unmatched:
            tr = Track(id=self._next_id, bbox=boxes[bi], started_at=t, last_seen=t)
            tr.history.append((t, boxes[bi]))
            self.tracks.append(tr)
            self._next_id += 1

        # 移除丢失过久的目标
        self.tracks = [tr for tr in self.tracks if tr.age <= self.max_age]
        return [tr for tr in self.tracks if tr.hits >= self.min_hits]

    def reset(self) -> None:
        self.tracks.clear()


def inside(b: Box, roi: Box) -> bool:
    """底边中点是否落在 ROI 内（与 policy.py 的计数口径一致）。"""
    x, y = bottom(b)
    l, t, r, d = roi
    return l <= x <= r and t <= y <= d


class IntrusionMonitor:
    """基于跟踪轨迹判断越界方向、停留时长与逆行。

    allowed_dir 为允许的通行方向（归一化向量），例如 (1.0, 0.0) 表示只允许向右。
    若为 None 则不判定逆行。
    """

    def __init__(self, roi: Box, dwell_s: float = 5.0,
                 allowed_dir: Optional[Tuple[float, float]] = None):
        self.roi = roi
        self.dwell_s = dwell_s
        self.allowed_dir = allowed_dir
        # track_id -> 状态
        self.in_roi_since: dict = {}
        self.entry_point: dict = {}
        self.prev_inside: dict = {}

    def update(self, tracks: Sequence[Track], t: float) -> List[dict]:
        events: List[dict] = []
        for tr in tracks:
            now_in = inside(tr.bbox, self.roi)
            was_in = self.prev_inside.get(tr.id, False)

            if now_in and not was_in:
                # 刚进入 ROI
                self.in_roi_since[tr.id] = t
                self.entry_point[tr.id] = center(tr.bbox)
                events.append(dict(track_id=tr.id, type="enter", at=t))

            if now_in:
                entered = self.in_roi_since.get(tr.id, t)
                if t - entered >= self.dwell_s:
                    events.append(dict(track_id=tr.id, type="dwell", at=t,
                                       duration=t - entered))
                    # 停留只上报一次，重置计时避免重复
                    self.in_roi_since[tr.id] = t

                # 逆行：运动方向与允许方向相反
                if self.allowed_dir is not None:
                    ep = self.entry_point.get(tr.id)
                    if ep is not None:
                        cp = center(tr.bbox)
                        dx, dy = cp[0] - ep[0], cp[1] - ep[1]
                        if dx * self.allowed_dir[0] + dy * self.allowed_dir[1] < 0:
                            events.append(dict(track_id=tr.id, type="wrong_way", at=t))

            elif was_in:
                events.append(dict(track_id=tr.id, type="exit", at=t))
                self.in_roi_since.pop(tr.id, None)
                self.entry_point.pop(tr.id, None)

            self.prev_inside[tr.id] = now_in
        return events

    def reset(self) -> None:
        self.in_roi_since.clear()
        self.entry_point.clear()
        self.prev_inside.clear()

# -*- coding: utf-8 -*-
"""打架识别（规则级疑似冲突判定）。

不训练行为分类模型，仅用「多人近距离接触 + 关节运动速度」做启发式判定：
1. 至少 min_persons 人。
2. 至少一对人近距离接触：包围框 IoU 超过 body_overlap，或中心距离小于
   proximity_ratio * 平均框宽。
3. 辅助信号：手腕/肘关节的归一化位移速度超过 motion_threshold（需跨帧）。

结果标注为「疑似冲突，需人工核验」，不作为确定结论。配合 events.py 的 conflict
事件（min_duration）过滤瞬间的擦肩而过。
"""
import math
from typing import Any, Dict, List, Optional, Tuple

from tracking import IoUTracker, iou, center


def contact_pairs(persons: List[Dict[str, Any]], cfg: Dict[str, Any]) -> List[Dict[str, Any]]:
    """返回近距离接触的两人对（索引、重叠度、中心距离）。"""
    pairs = []
    n = len(persons)
    for i in range(n):
        for j in range(i + 1, n):
            b1 = tuple(persons[i]["bbox"])
            b2 = tuple(persons[j]["bbox"])
            ov = iou(b1, b2)
            c1 = center(b1)
            c2 = center(b2)
            dist = math.hypot(c1[0] - c2[0], c1[1] - c2[1])
            avg_w = ((b1[2] - b1[0]) + (b2[2] - b2[0])) / 2.0
            close = ov > cfg["body_overlap"] or (avg_w > 1e-6 and dist < cfg["proximity_ratio"] * avg_w)
            if close:
                pairs.append(dict(i=i, j=j, iou=ov, dist=dist))
    return pairs


def frame_conflict(persons: List[Dict[str, Any]], cfg: Dict[str, Any]) -> Tuple[bool, str, List[Dict[str, Any]]]:
    """单帧是否有疑似冲突。返回 (是否冲突, 原因, 接触对)。"""
    if len(persons) < cfg["min_persons"]:
        return False, "", []
    pairs = contact_pairs(persons, cfg)
    if not pairs:
        return False, "", []
    reason = f"检测到 {len(persons)} 人近距离接触"
    return True, reason, pairs


# 参与运动速度计算的关键点（手腕、肘、肩），打架时这些部位运动剧烈
_MOTION_JOINTS = (9, 10, 7, 8, 5, 6)


def joint_speed(prev_kpts: List[Tuple[float, float]], cur_kpts: List[Tuple[float, float]],
                dt: float) -> float:
    """关节平均位移速度（归一化坐标/秒），取运动关节的平均。"""
    if dt <= 1e-6:
        return 0.0
    speeds = []
    for idx in _MOTION_JOINTS:
        dx = cur_kpts[idx][0] - prev_kpts[idx][0]
        dy = cur_kpts[idx][1] - prev_kpts[idx][1]
        speeds.append(math.hypot(dx, dy) / dt)
    return sum(speeds) / len(speeds) if speeds else 0.0


class ConflictDetector:
    """跟踪人员并综合近距离 + 运动速度判断疑似冲突。"""

    def __init__(self, cfg: Dict[str, Any]):
        self.cfg = cfg
        self.tracker = IoUTracker(iou_threshold=0.3, max_age=30, min_hits=1)
        self.prev_kpts: Dict[int, Tuple[List[Tuple[float, float]], float]] = {}

    def detect(self, persons: List[Dict[str, Any]], t: float) -> Dict[str, Any]:
        conflict, reason, pairs = frame_conflict(persons, self.cfg)
        result = dict(conflict=conflict, reason=reason, pairs=pairs, motion=0.0)

        if conflict and all("kpts" in p for p in persons):
            # 用 IoU 关联上一帧，计算运动速度作为辅助信号
            tracks = self.tracker.update([tuple(p["bbox"]) for p in persons], t)
            speeds = []
            for tr in tracks:
                # 找到当前帧与 tr 最匹配的人
                best = max(range(len(persons)), key=lambda k: iou(tuple(persons[k]["bbox"]), tr.bbox))
                cur = persons[best]
                if tr.id in self.prev_kpts:
                    prev, pt = self.prev_kpts[tr.id]
                    sp = joint_speed(prev, [tuple(k) for k in cur["kpts"]], t - pt)
                    speeds.append(sp)
                self.prev_kpts[tr.id] = ([tuple(k) for k in cur["kpts"]], t)
            if speeds:
                result["motion"] = max(speeds)
                if result["motion"] >= self.cfg["motion_threshold"]:
                    result["reason"] += f"，运动剧烈（速度 {result['motion']:.2f}）"

        return result

    def reset(self) -> None:
        self.tracker.reset()
        self.prev_kpts.clear()

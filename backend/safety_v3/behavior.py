# -*- coding: utf-8 -*-
"""行为分析整合：串联四项连续能力（越界追踪、倒地、冲突、时序事件）。

作为 server.py 之外的一层，输入一帧的检测结果与图像，输出触发的事件。
- 车辆越界/逆行：用 vision 输出的车辆框做 IoU 跟踪 + ROI 判定。
- 人员倒地：用 yolo11n-pose 关键点判定（隔帧推理以适配 CPU），
  并与公开预训练倒地检测模型（models/fall_best.pt）并联，任一命中即视为证据。
- 疑似冲突：用人员框的近距离接触判定（规则级），并与公开预训练打架检测模型
  （models/fight_best.pt）并联。
- 时序聚合：所有帧级信号经 events.EventTracker 去抖后才上报。
"""
import time
from typing import Any, Dict, List, Optional, Tuple

import config
from detectors import BoxDetector
from events import EventTracker, EventSpec
from fall import FallDetector
from fight import ConflictDetector
from tracking import IoUTracker, IntrusionMonitor
from vision import vehicles

# 公开检测权重可能使用的类别名，统一转小写后匹配
FALL_LABELS = {"fallen", "fall", "falling"}
FIGHT_LABELS = {"fight", "fighting", "violent", "violence", "aggressive"}


class BehaviorPipeline:
    def __init__(self, root, cfg: Optional[Dict[str, Any]] = None):
        cfg = cfg or config.CONFIG
        self.cfg = cfg
        self.root = root
        # 时序事件引擎
        self.events = EventTracker({k: EventSpec.from_dict(v) for k, v in cfg["events"].items()})
        # 车辆追踪 + 越界
        trk = cfg["tracking"]
        self.veh_tracker = IoUTracker(trk["iou_threshold"], trk["max_age_frames"], trk["min_hits"])
        self.intrusion: Optional[IntrusionMonitor] = None
        # 倒地（姿态）与冲突（规则）
        pose_cfg = cfg["inference"]
        model_path = root / "models" / pose_cfg["pose_model"]
        self.fall = FallDetector(str(model_path), pose_cfg["device"], pose_cfg["pose_imgsz"],
                                 cfg["fall"]) if model_path.is_file() else None
        self.conflict = ConflictDetector(cfg["fight"])
        # 公开预训练检测权重，作为并列证据；文件缺失时为 None，不影响原规则
        fall_path = root / "models" / pose_cfg.get("fall_model", "fall_best.pt")
        self.fall_box = BoxDetector(fall_path, FALL_LABELS,
                                    pose_cfg.get("fall_box_conf", 0.60),
                                    pose_cfg["device"],
                                    pose_cfg.get("detect_imgsz", 640)) if fall_path.is_file() else None
        fight_path = root / "models" / pose_cfg.get("fight_model", "fight_best.pt")
        self.fight_box = BoxDetector(fight_path, FIGHT_LABELS,
                                     pose_cfg.get("fight_box_conf", 0.50),
                                     pose_cfg["device"],
                                     pose_cfg.get("detect_imgsz", 640)) if fight_path.is_file() else None
        self._frame_count = 0
        self._last_pose: List[Dict[str, Any]] = []

    def _pose_due(self) -> bool:
        skip = max(1, int(self.cfg["inference"].get("frame_skip", 3)))
        self._frame_count += 1
        return self._frame_count % skip == 0

    def set_roi(self, roi: Optional[Tuple[float, float, float, float]],
                allowed_dir: Optional[Tuple[float, float]] = None) -> None:
        if roi is None:
            self.intrusion = None
        else:
            self.intrusion = IntrusionMonitor(roi, self.cfg["tracking"]["dwell_s"], allowed_dir)

    def process_frame(self, im, detections: List[Tuple[str, float, Tuple[float, float, float, float]]],
                      roi: Optional[Tuple[float, float, float, float]] = None,
                      allowed_dir: Optional[Tuple[float, float]] = None,
                      t: Optional[float] = None) -> Dict[str, Any]:
        """处理一帧。detections 为 (label, score, box) 列表，box 归一化 xyxy。

        返回 dict：signals（帧级信号）与 triggered（时序聚合后触发的事件）。
        """
        if t is None:
            t = time.monotonic()
        if roi is not None and (self.intrusion is None or self.intrusion.roi != roi):
            self.set_roi(roi, allowed_dir)

        person_boxes = [b for l, s, b in detections if l == "person"]
        vehicle_boxes = [tuple(b) for l, s, b in detections if l in vehicles]

        signals: Dict[str, Any] = dict(fall=False, conflict=False, intrusion=False,
                                       wrong_way=False, dwell=False, fall_detail=[], pairs=[])

        # 1. 车辆越界 / 逆行 / 停留
        if self.intrusion is not None and vehicle_boxes:
            tracks = self.veh_tracker.update(vehicle_boxes, t)
            for ev in self.intrusion.update(tracks, t):
                if ev["type"] in ("enter", "dwell"):
                    signals["intrusion"] = True
                    if ev["type"] == "dwell":
                        signals["dwell"] = True
                elif ev["type"] == "wrong_way":
                    signals["wrong_way"] = True

        # 2. 人员倒地：姿态规则 + 预训练检测模型，两者任一命中即为证据
        due = self._pose_due()
        if due:
            if self.fall is not None and person_boxes:
                self._last_pose = self.fall.detect(im)
            if self.fall_box is not None:
                hits = self.fall_box.detect(im)
                if hits:
                    signals["fall"] = True
                    signals["fall_detail"] = signals["fall_detail"] + [
                        dict(source="fall_model", label=h["label"], score=round(h["score"], 3),
                             bbox=h["bbox"]) for h in hits]
        fallen = [r for r in self._last_pose if r.get("fallen")]
        if fallen:
            signals["fall"] = True
            signals["fall_detail"] = signals["fall_detail"] + fallen

        # 3. 疑似冲突：人员框近距离规则 + 预训练打架检测模型
        if len(person_boxes) >= self.cfg["fight"]["min_persons"]:
            persons = [dict(bbox=list(b)) for b in person_boxes]
            c = self.conflict.detect(persons, t)
            if c["conflict"]:
                signals["conflict"] = True
                signals["pairs"] = c["pairs"]
        if due and self.fight_box is not None:
            hits = self.fight_box.detect(im)
            if hits:
                signals["conflict"] = True
                signals["pairs"] = signals["pairs"] + [
                    dict(source="fight_model", label=h["label"], score=round(h["score"], 3),
                         bbox=h["bbox"]) for h in hits]

        # 4. 时序聚合，触发事件
        self.events.observe("fall", t, signals["fall"], signals["fall_detail"])
        self.events.observe("conflict", t, signals["conflict"], signals["pairs"])
        self.events.observe("intrusion", t, signals["intrusion"])
        self.events.observe("wrong_way", t, signals["wrong_way"])
        triggered = [dict(name=e.name, detail=e.detail) for e in self.events.poll(t)]

        return dict(signals=signals, triggered=triggered)

    def reset(self) -> None:
        self.events.reset()
        self.veh_tracker.reset()
        if self.intrusion is not None:
            self.intrusion.reset()
        self.conflict.reset()
        self._last_pose = []

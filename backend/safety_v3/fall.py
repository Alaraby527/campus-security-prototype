# -*- coding: utf-8 -*-
"""人员倒地识别：基于 YOLO11-pose 关键点的规则判定。

判据采用「主判据 + 辅助判据」组合，降低弯腰/蹲下误判：
- 主判据：躯干夹角（肩中点 -> 髋中点与竖直向下夹角）超过阈值。
- 辅助判据：包围框宽高比超过阈值，或头髋垂直落差占框高比例低于阈值。
- 判定：主判据成立 且 任一辅助判据成立，才判为疑似倒地。

仅用规则，未训练行为分类器；仍需配合 events.py 的「持续时长」过滤，并如实标注为疑似。
"""
import math
from typing import Any, Dict, List, Optional, Tuple

# COCO 关键点索引
NOSE = 0
L_SHOULDER, R_SHOULDER = 5, 6
L_HIP, R_HIP = 11, 12


def _mid(kpts: List[Tuple[float, float]], i: int, j: int) -> Tuple[float, float]:
    return ((kpts[i][0] + kpts[j][0]) / 2.0, (kpts[i][1] + kpts[j][1]) / 2.0)


def torso_angle_deg(kpts: List[Tuple[float, float]]) -> float:
    """躯干（肩中点 -> 髋中点）与竖直向下方向的夹角（度）。站立约 0，横躺约 90。"""
    sx, sy = _mid(kpts, L_SHOULDER, R_SHOULDER)
    hx, hy = _mid(kpts, L_HIP, R_HIP)
    dx, dy = hx - sx, hy - sy
    norm = math.hypot(dx, dy)
    if norm < 1e-6:
        return 0.0
    cos = dy / norm  # 与竖直向下 (0,1) 的余弦
    cos = max(-1.0, min(1.0, cos))
    return math.degrees(math.acos(cos))


def fall_scores(kpts: List[Tuple[float, float]], conf: List[float],
                bbox: Tuple[float, float, float, float], cfg: Dict[str, Any]) -> Dict[str, Any]:
    """从单人的关键点、置信度、包围框计算倒地判据。kpts 为归一化 xy，bbox 为 xyxy。"""
    # 可靠性门槛：躯干四端点（肩、髋）置信度都要足够。鼻子易被遮挡，不参与门槛。
    core = (L_SHOULDER, R_SHOULDER, L_HIP, R_HIP)
    if any(conf[i] < cfg["pose_conf"] for i in core):
        return dict(fallen=False, reliable=False, angle=0.0, wh=0.0, head_hip=None, reasons=[])

    x1, y1, x2, y2 = bbox
    w = max(1e-6, x2 - x1)
    h = max(1e-6, y2 - y1)

    angle = torso_angle_deg(kpts)
    wh = w / h
    # 头髋落差仅在鼻子关键点可靠时计算，否则跳过该辅助判据
    nose_ok = conf[NOSE] >= cfg["pose_conf"]
    if nose_ok:
        head_y = kpts[NOSE][1]
        hip_y = _mid(kpts, L_HIP, R_HIP)[1]
        head_hip = abs(head_y - hip_y) / h
    else:
        head_hip = None

    primary = angle > cfg["torso_angle_deg"]
    aux = wh > cfg["wh_ratio"] or (nose_ok and head_hip < cfg["head_hip_ratio"])
    fallen = primary and aux

    reasons = []
    if primary:
        reasons.append(f"躯干夹角 {angle:.0f}°")
    if wh > cfg["wh_ratio"]:
        reasons.append(f"宽高比 {wh:.2f}")
    if head_hip is not None and head_hip < cfg["head_hip_ratio"]:
        reasons.append(f"头髋落差 {head_hip:.2f}")

    return dict(fallen=fallen, reliable=True, angle=angle, wh=wh,
                head_hip=head_hip, reasons=reasons)


class FallDetector:
    """加载 pose 模型，对单帧推理并输出每个人的倒地判定。"""

    def __init__(self, model_path: str, device: str = "cpu", imgsz: int = 640,
                 cfg: Optional[Dict[str, Any]] = None):
        self.cfg = cfg or {}
        self.model = None
        self.model_path = model_path
        self.device = device
        self.imgsz = imgsz

    def _load(self):
        from ultralytics import YOLO
        self.model = YOLO(self.model_path)

    def detect(self, im) -> List[Dict[str, Any]]:
        """im 为 numpy 数组（BGR 或 RGB），返回每人的倒地判定。"""
        if self.model is None:
            self._load()
        import numpy as np
        result = self.model.predict(np.asarray(im), imgsz=self.imgsz, device=self.device,
                                    verbose=False, conf=0.25)[0]
        if result.keypoints is None or len(result.keypoints) == 0:
            return []
        kpts = result.keypoints.xyn.cpu().numpy()   # (N,17,2) 归一化
        conf = result.keypoints.conf.cpu().numpy()  # (N,17)
        boxes = result.boxes.xyxyn.cpu().numpy()    # (N,4) 归一化 xyxy
        out = []
        for k, c, b in zip(kpts, conf, boxes):
            r = fall_scores([tuple(p) for p in k], [float(v) for v in c],
                            (float(b[0]), float(b[1]), float(b[2]), float(b[3])), self.cfg)
            r["bbox"] = [float(v) for v in b]
            out.append(r)
        return out

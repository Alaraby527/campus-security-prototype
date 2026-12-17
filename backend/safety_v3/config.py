# -*- coding: utf-8 -*-
"""加载 config.yaml，提供带默认值的配置访问。"""
from pathlib import Path
from typing import Any, Dict
import yaml

_HERE = Path(__file__).resolve().parent
_PATH = _HERE / "config.yaml"

# 与 config.yaml 完全对应的默认值，文件缺失或字段缺省时兜底。
_DEFAULTS: Dict[str, Any] = {
    "events": {
        "intrusion": {"window": 3.0, "min_frames": 2, "min_duration": 1.0, "cooldown": 20.0},
        "wrong_way": {"window": 3.0, "min_frames": 2, "min_duration": 1.0, "cooldown": 20.0},
        "fall": {"window": 4.0, "min_frames": 3, "min_duration": 1.5, "cooldown": 30.0},
        "conflict": {"window": 5.0, "min_frames": 3, "min_duration": 2.0, "cooldown": 30.0},
    },
    "tracking": {
        "iou_threshold": 0.3,
        "max_age_frames": 30,
        "min_hits": 3,
        "dwell_s": 5.0,
        "speed_scale": 1.0,
    },
    "fall": {
        "pose_conf": 0.35,
        "torso_angle_deg": 45.0,
        "wh_ratio": 1.5,
        "head_hip_ratio": 0.2,
    },
    "fight": {
        "min_persons": 2,
        "proximity_ratio": 0.8,
        "motion_threshold": 0.15,
        "body_overlap": 0.35,
    },
    "inference": {
        "device": "cpu",
        "frame_skip": 3,
        "pose_imgsz": 640,
        "pose_model": "yolo11n-pose.pt",
        "fall_model": "fall_best.pt",
        "fall_box_conf": 0.60,
        "fight_model": "fight_best.pt",
        "fight_box_conf": 0.50,
        "detect_imgsz": 640,
    },
}


def _merge(base: Dict, override: Dict) -> Dict:
    out = dict(base)
    for k, v in override.items():
        if isinstance(v, dict) and isinstance(out.get(k), dict):
            out[k] = _merge(out[k], v)
        else:
            out[k] = v
    return out


def load() -> Dict[str, Any]:
    data = {}
    if _PATH.is_file():
        try:
            data = yaml.safe_load(_PATH.read_text(encoding="utf-8")) or {}
        except yaml.YAMLError:
            data = {}
    return _merge(_DEFAULTS, data)


CONFIG = load()


def get(section: str, key: str, default: Any = None) -> Any:
    return CONFIG.get(section, {}).get(key, default)

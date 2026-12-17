# -*- coding: utf-8 -*-
"""通用 YOLO 检测模型封装：把公开预训练权重当作行为识别的一路证据。

与 fall.py（姿态规则）、fight.py（距离规则）并联使用，不替代原有规则：
- 权重文件缺失时 ready 为 False，调用方按「无此证据」处理，老流程不受影响。
- 只返回目标类别名的框，其余类别忽略，便于跨数据集对齐命名差异。
- 输入为 PIL 图像，内部转 BGR 与 vision.py 的预处理保持一致。
"""
from pathlib import Path
from typing import Any, Dict, Iterable, List, Optional


class BoxDetector:
    def __init__(self, model_path, labels: Iterable[str], conf: float = 0.5,
                 device: str = "cpu", imgsz: int = 640):
        self.model_path = str(model_path)
        self.labels = {str(l).lower() for l in labels}
        self.conf = float(conf)
        self.device = device
        self.imgsz = imgsz
        self.model = None

    @property
    def ready(self) -> bool:
        return Path(self.model_path).is_file()

    def _load(self) -> None:
        from ultralytics import YOLO
        self.model = YOLO(self.model_path)

    def detect(self, im) -> List[Dict[str, Any]]:
        """返回 [{label, score, bbox}]，bbox 为归一化 xyxy。"""
        if not self.ready:
            return []
        if self.model is None:
            self._load()
        import numpy as np
        arr = np.asarray(im)
        if arr.ndim == 3 and arr.shape[2] == 3:
            arr = arr[:, :, ::-1].copy()
        r = self.model.predict(arr, imgsz=self.imgsz, conf=self.conf,
                               device=self.device, verbose=False)[0]
        names = {i: str(n).lower() for i, n in r.names.items()}
        out: List[Dict[str, Any]] = []
        for c, s, b in zip(r.boxes.cls.tolist(), r.boxes.conf.tolist(), r.boxes.xyxyn.tolist()):
            name = names[int(c)]
            if name in self.labels:
                out.append(dict(label=name, score=float(s), bbox=[float(v) for v in b]))
        return out

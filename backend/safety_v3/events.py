# -*- coding: utf-8 -*-
"""时序事件引擎：把逐帧检测结果聚合成稳定的安全事件。

设计目标
--------
单帧检测存在抖动（偶尔漏检、误检）。本模块用「滑动窗口投票 + 最短持续时长 +
冷却期」把「帧级结论」转成「事件级结论」，作为连续行为识别的底座。

- 滑窗投票：窗口内满足帧数达到 min_frames 才认为「当前处于满足状态」，容忍单帧抖动。
- 最短持续：满足状态须持续 min_duration 秒才触发事件，排除瞬间误检。
- 冷却期：事件触发后 cooldown 秒内不重复上报，避免同一事件反复告警。

时间统一使用 time.monotonic()（秒），与 policy.py 一致；不同来源的绝对时间不混用。
"""
from collections import defaultdict, deque
from dataclasses import dataclass, field
from typing import Any, Dict, List, Optional


@dataclass
class EventSpec:
    """单个事件类型的时序参数。"""
    window: float = 3.0        # 滑动窗口秒数
    min_frames: int = 2        # 窗口内最少满足帧数
    min_duration: float = 0.0  # 满足状态最短持续秒数
    cooldown: float = 30.0     # 触发后冷却秒数

    @staticmethod
    def from_dict(d: Dict[str, Any]) -> "EventSpec":
        return EventSpec(
            window=float(d.get("window", 3.0)),
            min_frames=int(d.get("min_frames", 2)),
            min_duration=float(d.get("min_duration", 0.0)),
            cooldown=float(d.get("cooldown", 30.0)),
        )


@dataclass
class Event:
    """一次触发的事件。"""
    name: str
    started_at: float          # 满足状态的起始时间
    triggered_at: float        # 触发时间
    detail: Any = None


class EventTracker:
    """管理多类事件的时序状态机。

    每个事件名对应一个状态：idle -> pending -> active（触发）-> 冷却 -> idle。
    """

    def __init__(self, specs: Optional[Dict[str, EventSpec]] = None):
        self.specs: Dict[str, EventSpec] = specs or {}
        self.frames: Dict[str, deque] = defaultdict(deque)
        self.state: Dict[str, str] = {}          # idle / pending / active
        self.satisfied_since: Dict[str, float] = {}
        self.cooldown_until: Dict[str, float] = {}

    def add_spec(self, name: str, spec: EventSpec) -> None:
        self.specs[name] = spec

    def observe(self, name: str, t: float, active: bool, detail: Any = None) -> None:
        """记录一帧观测。active 为 True 表示该帧满足该事件的触发条件。"""
        spec = self.specs[name]
        q = self.frames[name]
        q.append((t, active, detail))
        while q and t - q[0][0] > spec.window:
            q.popleft()

        satisfied = sum(1 for _, a, _ in q if a) >= spec.min_frames
        st = self.state.setdefault(name, "idle")

        if satisfied:
            if st == "idle":
                if t >= self.cooldown_until.get(name, 0.0):
                    self.satisfied_since[name] = t
                    self.state[name] = "pending"
            elif st == "pending":
                if t - self.satisfied_since.get(name, t) >= spec.min_duration:
                    self.state[name] = "active"
        else:
            if st == "pending":
                self.state[name] = "idle"
                self.satisfied_since.pop(name, None)
            elif st == "active":
                # 满足状态中断，未触发即回落；已触发则在 poll 里进入冷却
                self.state[name] = "idle"
                self.satisfied_since.pop(name, None)

    def poll(self, t: float) -> List[Event]:
        """取出并清空已触发的事件，触发后进入冷却期。"""
        out: List[Event] = []
        for name, st in list(self.state.items()):
            if st == "active":
                spec = self.specs[name]
                q = self.frames[name]
                detail = next((d for _, a, d in reversed(q) if a), None)
                out.append(Event(
                    name=name,
                    started_at=self.satisfied_since.get(name, t),
                    triggered_at=t,
                    detail=detail,
                ))
                self.state[name] = "idle"
                self.satisfied_since.pop(name, None)
                self.cooldown_until[name] = t + spec.cooldown
        return out

    def is_satisfied(self, name: str) -> bool:
        """当前是否处于满足状态（供外部查询持续性，不触发事件）。"""
        return self.state.get(name) in ("pending", "active")

    def reset(self, name: Optional[str] = None) -> None:
        if name is None:
            self.frames.clear()
            self.state.clear()
            self.satisfied_since.clear()
            self.cooldown_until.clear()
        else:
            self.frames.pop(name, None)
            self.state.pop(name, None)
            self.satisfied_since.pop(name, None)
            self.cooldown_until.pop(name, None)


def default_specs() -> Dict[str, EventSpec]:
    """四项连续行为的默认时序参数，可在 config 中覆盖。"""
    return {
        # 车辆越界：单帧即可立项，但要求持续 1 秒避免单帧抖动
        "intrusion": EventSpec(window=3.0, min_frames=2, min_duration=1.0, cooldown=20.0),
        # 车辆逆行：方向相反，同样要求持续
        "wrong_way": EventSpec(window=3.0, min_frames=2, min_duration=1.0, cooldown=20.0),
        # 人员倒地：姿态异常需持续 1.5 秒，排除蹲下/弯腰瞬间
        "fall": EventSpec(window=4.0, min_frames=3, min_duration=1.5, cooldown=30.0),
        # 疑似冲突：多人近距离 + 剧烈运动，持续 2 秒
        "conflict": EventSpec(window=5.0, min_frames=3, min_duration=2.0, cooldown=30.0),
    }

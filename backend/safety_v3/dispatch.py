"""处置可达性：手环位置 -> 到场时间预估 -> 超时/不可达升级。

坐标口径：校园平面米制坐标 (x, y)，楼层单独给；直线距离乘绕行系数近似实际路径。
手环位置由 /guards/position 上报，演示阶段用模拟数据，接真实硬件时只需替换数据源。
"""
import json
from datetime import datetime, timezone
from math import hypot
from threading import RLock

import yaml

DEFAULTS = dict(
    walk_mps=1.2,
    detour=1.25,
    floor_penalty_s=25.0,
    sla={'L3': 120, 'L2': 300, 'L1': 0},
    ack_timeout={'L3': 30, 'L2': 90, 'L1': 0},
)

_lock = RLock()
_guards = {}
_cfg = dict(DEFAULTS)


def load_config(path):
    global _cfg
    try:
        raw = yaml.safe_load(open(path, encoding='utf-8')) or {}
    except Exception:
        return _cfg
    section = raw.get('respond') or {}
    cfg = json.loads(json.dumps(DEFAULTS))
    for key in ('walk_mps', 'detour', 'floor_penalty_s'):
        if key in section:
            cfg[key] = float(section[key])
    for key in ('sla', 'ack_timeout'):
        if isinstance(section.get(key), dict):
            cfg[key].update({str(k).upper(): float(v) for k, v in section[key].items()})
    _cfg = cfg
    return _cfg


def config():
    return dict(_cfg)


def load(path):
    global _guards
    try:
        rows = json.loads(open(path, encoding='utf-8').read())
    except Exception:
        rows = []
    with _lock:
        _guards = {row['id']: dict(row) for row in rows if row.get('id')}
    return list(_guards.values())


def update(guard_id, pos, name=None, campus_id=None):
    if not (isinstance(pos, (list, tuple)) and len(pos) == 3):
        raise ValueError('pos 需要 [x, y, floor]')
    with _lock:
        guard = dict(_guards.get(guard_id) or {'id': guard_id, 'name': name or guard_id})
        guard['pos'] = [float(v) for v in pos]
        if name:
            guard['name'] = name
        if campus_id:
            guard['campusId'] = campus_id
        guard['updatedAt'] = datetime.now(timezone.utc).isoformat(timespec='seconds')
        _guards[guard_id] = guard
    return dict(guard)


def guards():
    with _lock:
        return [dict(g) for g in _guards.values()]


def _eta(guard, target):
    gx, gy, gf = guard['pos']
    tx, ty, tf = target
    dist = hypot(tx - gx, ty - gy) * _cfg['detour']
    seconds = dist / _cfg['walk_mps'] + abs(tf - gf) * _cfg['floor_penalty_s']
    return round(dist, 1), round(seconds, 1)


def assess(level, target, created=None, campus=None, acknowledged=False):
    """给定事件等级与点位坐标，返回最近保安、到场预估与是否需要升级。"""
    level = str(level).upper()
    sla = float(_cfg['sla'].get(level, 0))
    ack = float(_cfg['ack_timeout'].get(level, 0))
    rows = []
    for guard in guards():
        if campus and guard.get('campusId') and guard['campusId'] != campus:
            continue
        if not guard.get('pos'):
            continue
        dist, seconds = _eta(guard, target)
        rows.append(dict(guardId=guard['id'], name=guard.get('name') or guard['id'],
                         distanceM=dist, etaSeconds=seconds,
                         withinSla=bool(sla == 0 or seconds <= sla)))
    rows.sort(key=lambda r: r['etaSeconds'])
    best = rows[0] if rows else None

    age = None
    if created is not None:
        age = round((datetime.now(timezone.utc) - created).total_seconds(), 1)

    reasons = []
    escalate = level in ('L2', 'L3')
    all_too_far = bool(rows) and not any(r['withinSla'] for r in rows)
    if level in ('L2', 'L3'):
        if not best:
            reasons.append('该校区没有上报位置的在岗保安')
        elif all_too_far:
            reasons.append(
                f"全部 {len(rows)} 名在岗保安均无法按时到场，最近 {best['name']} 距 {best['distanceM']:.0f} 米、"
                f'预计 {best["etaSeconds"]:.0f} 秒，超过 {level} 到场时限 {sla:.0f} 秒')
        elif not best['withinSla']:
            reasons.append(
                f"最近保安 {best['name']} 距 {best['distanceM']:.0f} 米、预计 {best['etaSeconds']:.0f} 秒到场，"
                f'超过 {level} 到场时限 {sla:.0f} 秒')
        if not acknowledged and age is not None and ack and age >= ack:
            reasons.append(f'已等待 {age:.0f} 秒仍未确认，超过 {level} 确认时限 {ack:.0f} 秒')
        escalate = bool(reasons)
    return dict(
        level=level, campusId=campus, slaSeconds=sla, ackTimeoutSeconds=ack,
        ageSeconds=age, acknowledged=acknowledged,
        guards=rows[:3], best=best, allTooFar=all_too_far,
        escalate=escalate, reasons=reasons,
        reportTo=['校方值班领导', '区域安全负责人'] if escalate else ['当班保安'],
    )


_assignments = {}


def assign(event_id, guard, level):
    """把事件自动派给最近的当班保安，同一事件只派一次。"""
    with _lock:
        record = _assignments.get(event_id)
        if record is None:
            record = dict(
                eventId=event_id,
                guardId=guard['guardId'],
                name=guard['name'],
                distanceM=guard['distanceM'],
                etaSeconds=guard['etaSeconds'],
                level=level,
                assignedAt=datetime.now(timezone.utc).isoformat(timespec='seconds'),
                status='notified',
            )
            _assignments[event_id] = record
        return dict(record)

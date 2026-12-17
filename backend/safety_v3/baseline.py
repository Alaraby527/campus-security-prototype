# -*- coding: utf-8 -*-
"""历史客流基线与短时预测。

基线：按「摄像头 + 星期 + 15 分钟时段」统计历史人数分布，给出 P50/P90，
用于判断当前人数是否偏离该点位自身的正常规律，而不是只看固定阈值。
- 样本优先取同星期同时段，样本不足时放宽到所有星期，仍不足则返回 warming。
- 冷启动（样本数 < min_samples）不参与判定，完全回落到时段阈值规则，
  避免刚上线就把正常客流当异常。
- 只保留最近 keep_days 天。每个摄像头每天每个时段只保留一条记录，取当日该时段的峰值人数，
  这样高频视频流不会把库撑爆，统计上用的也是「这个点这个时间平时最多多少人」。

预测：用最近一段采样的线性斜率外推，估算还有多久达到提醒线，
用于「还没超线但正在快速聚集」的提前预警。

存储使用独立 SQLite 文件，不动事件库表结构。
"""
import sqlite3
from contextlib import closing
from datetime import datetime, timedelta, timezone
from threading import RLock

BJT = timezone(timedelta(hours=8))
SLOT_MIN = 15
SLOTS = 24 * 60 // SLOT_MIN


def _cut(at):
    """返回 (星期, 时段格, 日期)；时段按北京时间 15 分钟切分。"""
    local = at.astimezone(BJT)
    return local.weekday(), (local.hour * 60 + local.minute) // SLOT_MIN, local.date().isoformat()


def _pct(values, q):
    """最近秩分位数，避免依赖 numpy。"""
    if not values:
        return None
    idx = min(len(values) - 1, max(0, int(round(q * (len(values) - 1)))))
    return values[idx]


class FlowBaseline:
    def __init__(self, path, min_samples=12, span=2, keep_days=60):
        self.path = str(path)
        self.min_samples = int(min_samples)
        self.span = int(span)          # 相邻时段合并的格数，2 表示前后各扩半小时
        self.keep_days = int(keep_days)
        self.lock = RLock()
        self._schema()
        self._purge()

    def _schema(self):
        with self.lock, closing(sqlite3.connect(self.path)) as conn:
            conn.executescript("""
            CREATE TABLE IF NOT EXISTS flow(
                camera TEXT, weekday INTEGER, slot INTEGER, day TEXT,
                counts INTEGER, digest TEXT);
            CREATE INDEX IF NOT EXISTS flow_idx ON flow(camera,weekday,slot,day);
            """)
            conn.commit()

    def _write(self, sql, args=()):
        """短连接写入，避免长期占用文件句柄。"""
        with self.lock, closing(sqlite3.connect(self.path)) as conn:
            with conn:
                cur = conn.execute(sql, args)
                return cur.fetchone()

    def _read(self, sql, args=()):
        with closing(sqlite3.connect(self.path)) as conn:
            return conn.execute(sql, args).fetchall()

    def _purge(self):
        cut = (datetime.now(BJT).date() - timedelta(days=self.keep_days)).isoformat()
        self._write('DELETE FROM flow WHERE day<?', (cut,))

    def record(self, camera, at, count, digest=None):
        """记录一次采样。返回 True 表示新建当日该时段记录，False 表示已存在（仅可能抬高峰值）。"""
        wd, slot, day = _cut(at)
        with self.lock:
            hit = self._read(
                'SELECT counts FROM flow WHERE camera=? AND weekday=? AND slot=? AND day=?',
                (camera, wd, slot, day))
            if hit:
                if int(count) > hit[0][0]:
                    self._write('UPDATE flow SET counts=? WHERE camera=? AND weekday=? AND slot=? AND day=?',
                                (int(count), camera, wd, slot, day))
                return False
            self._write('INSERT INTO flow VALUES(?,?,?,?,?,?)',
                        (camera, wd, slot, day, int(count), digest))
        return True

    def stats(self, camera, at):
        """返回该点位当前时段的基线分布；样本不足返回 warming。"""
        wd, slot, day = _cut(at)
        start = (datetime.fromisoformat(day) - timedelta(days=self.keep_days)).date().isoformat()
        rows = self._read(
            'SELECT counts, weekday FROM flow WHERE camera=? AND day>=? AND slot BETWEEN ? AND ?',
            (camera, start, slot - self.span, slot + self.span))
        if not rows:
            return dict(samples=0, p50=None, p90=None, max=None, scope='warming')
        same = [r[0] for r in rows if r[1] == wd]
        if len(same) >= self.min_samples:
            pool, scope = same, 'weekday'
        else:
            pool, scope = [r[0] for r in rows], 'slot'
        if len(pool) < self.min_samples:
            return dict(samples=len(pool), p50=None, p90=None, max=max(pool), scope='warming')
        vals = sorted(pool)
        return dict(samples=len(vals), p50=_pct(vals, .5), p90=_pct(vals, .9),
                    max=vals[-1], scope=scope)

    def close(self):
        """短连接模式无需关闭，保留接口以兼容调用方。"""



def forecast(history, horizon_s=120.0, min_slope=0.2):
    """对 [(时刻, 人数)] 做最小二乘外推，返回斜率与是否在快速上升。"""
    if len(history) < 3:
        return None
    ts = [h[0] for h in history]
    ns = [float(h[1]) for h in history]
    span = ts[-1] - ts[0]
    if span < 2:
        return None
    mt = sum(ts) / len(ts)
    mn = sum(ns) / len(ns)
    den = sum((x - mt) ** 2 for x in ts)
    if den <= 0:
        return None
    slope = sum((x - mt) * (y - mn) for x, y in zip(ts, ns)) / den
    rising = slope >= min_slope
    return dict(slope=round(slope, 3), span=round(span, 1), horizon_s=horizon_s,
                rising=rising, eta_s=None)


def eta_to_line(forecast_row, current, limit, cap_s=180.0):
    """由斜率估算到达提醒线所需时间，超出 cap_s 视为不可信。"""
    if not forecast_row or not forecast_row.get('rising') or limit is None:
        return None
    if current >= limit:
        return 0.0
    eta = (limit - current) / max(1e-6, forecast_row['slope'])
    return round(eta, 0) if eta <= cap_s else None

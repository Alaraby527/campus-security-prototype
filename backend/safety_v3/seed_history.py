# -*- coding: utf-8 -*-
"""预置演示用历史客流，让「历史客流基线」在演示时立刻可用。

为什么需要它：基线要每个点位积累 20 条以上同期样本才启用，冷启动期间判定
完全回落到固定时段阈值，演示时看不出基线的价值。本脚本按下面的规则生成
最近若干天的模拟客流，写进 runs/flow.db。

生成规则（工作日按校门作息，周末明显偏低）：
- 07:00-08:30 入校、16:00-17:30 放学：45-55 人
- 09:00-17:00 上课期间：5-12 人
- 其余时段：2-10 人
- 周末全天：2-8 人

效果：放学 50 人属于正常（L1，不报），上午 11:00 出现 50 人才是异常（L2），
这正是「人多本身不等于危险」的判断依据。

写库方式：先删除该摄像头的历史区间，再批量插入，重复运行不会重复计数。
默认不写今天，避免影响实时判定。数据是可配置的演示假设，不代表真实客流。
"""
import argparse
import os
import sqlite3
import sys
from datetime import datetime, timedelta
from pathlib import Path

import baseline as fb

root = Path(__file__).resolve().parent
data = Path(os.getenv('SAFETY_DATA', root / 'runs'))
DEFAULT_CAMERAS = ['demo-dense|1', 'demo-offpeak|1', 'demo-blocked|1',
                   'demo-crowd|1', 'demo-entrance|1']


def day_profile(weekday, rng):
    """返回该星期几每个 15 分钟时段的人数。"""
    out = {}
    for slot in range(fb.SLOTS):
        hour = slot * fb.SLOT_MIN // 60
        if weekday < 5 and (7 <= hour < 9):
            out[slot] = rng.randint(45, 55)
        elif weekday < 5 and (16 <= hour < 18):
            out[slot] = rng.randint(45, 55)
        elif weekday < 5 and (9 <= hour < 17):
            out[slot] = rng.randint(5, 12)
        elif weekday < 5:
            out[slot] = rng.randint(2, 10)
        else:
            out[slot] = rng.randint(2, 8)
    return out


def seed(db_path, cameras, days, seed_value=20261218):
    import random
    rng = random.Random(seed_value)
    fb.FlowBaseline(db_path)          # 确保表与索引存在
    today = datetime.now(fb.BJT).date()
    conn = sqlite3.connect(str(db_path))
    total = 0
    with conn:
        for cam in cameras:
            conn.execute('DELETE FROM flow WHERE camera=? AND day<?', (cam, today.isoformat()))
            rows = []
            for back in range(1, days + 1):
                day = today - timedelta(days=back)
                profile = day_profile(day.weekday(), rng)
                for slot, count in profile.items():
                    rows.append((cam, day.weekday(), slot, day.isoformat(), count, None))
            conn.executemany('INSERT INTO flow VALUES(?,?,?,?,?,?)', rows)
            total += len(rows)
            print(f'  {cam}: {len(rows)} 条（{days} 天 x {fb.SLOTS} 时段）')
    conn.close()
    return total


def main():
    p = argparse.ArgumentParser(description='生成演示用历史客流基线')
    p.add_argument('--days', type=int, default=42, help='生成最近多少天，默认 42')
    p.add_argument('--camera', action='append', help='只给指定摄像头生成，可重复')
    p.add_argument('--db', default=str(data / 'flow.db'), help='基线库路径')
    a = p.parse_args()
    cams = a.camera or DEFAULT_CAMERAS
    Path(a.db).parent.mkdir(parents=True, exist_ok=True)
    print(f'写入 {a.db}')
    total = seed(a.db, cams, a.days)
    bl = fb.FlowBaseline(a.db)
    for cam in cams:
        now = datetime.now(fb.BJT)
        st = bl.stats(cam, now)
        print(f'  {cam}: 当前时段样本 {st["samples"]}，P50 {st["p50"]}，P90 {st["p90"]}，口径 {st["scope"]}')
    print(f'共 {total} 条。启动服务后即可在 crowdContext.baseline 看到 scope=weekday 的基线与偏离判断。')


if __name__ == '__main__':
    sys.exit(main())

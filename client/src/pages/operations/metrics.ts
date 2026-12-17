import type { Campus, SecurityDevice, SecurityEvent } from '@/store/types';

const DAY_MS = 86400000;
const MINUTE_MS = 60000;
const FIRST_ACTION_KEYWORDS = ['人工确认', '自动', '派单'] as const;
const TREND_COLORS = ['#2fd3a0', '#3fb8f5', '#f5b441'] as const;

const ACTIVE_STATUSES: SecurityEvent['status'][] = [
  'pending',
  'observing',
  'dispatched',
];

const FINISHED_STATUSES: SecurityEvent['status'][] = [
  'closed',
  'cleared',
  'false_alarm',
];

export type CampusGrade = 'good' | 'watch' | 'risk';

export const GRADE_LABELS: Record<CampusGrade, string> = {
  good: '达标',
  watch: '关注',
  risk: '待改善',
};

export interface CampusStat {
  campusId: string;
  campusName: string;
  shortName: string;
  total: number;
  monthCount: number;
  prevMonthCount: number;
  monthDelta: number | null;
  avgResponse: number | null;
  responseSamples: number;
  closeRate: number | null;
  falseAlarmRate: number | null;
  closedCount: number;
  finishedCount: number;
  falseAlarmCount: number;
  activeCount: number;
  l3Count: number;
  todayCount: number;
  grade: CampusGrade;
}

export interface OverviewStat {
  campusCount: number;
  deviceCount: number;
  onlineDeviceCount: number;
  avgFirstActionSeconds: number | null;
  responseSamples: number;
  responseDeltaSeconds: number | null;
  responseTrend: 'up' | 'down' | 'flat';
  closeRate: number | null;
  finishedCount: number;
  closeRateDelta: number | null;
  monthCount: number;
  monthDelta: number | null;
}

export interface TrendBucket {
  label: string;
  start: number;
  end: number;
}

export interface TrendSeries {
  name: string;
  color: string;
  data: (number | null)[];
}

export interface ResponseTrend {
  granularity: 'week' | 'day';
  labels: string[];
  series: TrendSeries[];
  caption: string;
}

const startOfDay = (date: Date): number =>
  new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime();

const startOfWeek = (date: Date): number => {
  const base = startOfDay(date);
  const offset = (new Date(base).getDay() + 6) % 7;
  return base - offset * DAY_MS;
};

const monthKey = (date: Date): string =>
  `${date.getFullYear()}-${date.getMonth() + 1}`;

const average = (values: number[]): number | null =>
  values.length === 0
    ? null
    : values.reduce((sum, value) => sum + value, 0) / values.length;

const toPercent = (part: number, whole: number): number | null =>
  whole === 0 ? null : (part / whole) * 100;

const round1 = (value: number): number => Number(value.toFixed(1));

/**
 * 解析时间线节点的绝对时间。节点只存 `MM-DD` + `HH:MM:SS`，
 * 跨年时按事件创建时间推断年份。
 */
const parseNodeTimestamp = (
  event: SecurityEvent,
  dateLabel: string,
  timeLabel: string,
): number => {
  const created = new Date(event.createdAt);
  const timeParts = timeLabel.split(':').map(Number);
  if (timeParts.length < 2 || timeParts.some((part) => Number.isNaN(part))) {
    return Number.NaN;
  }
  const [hours, minutes, seconds = 0] = timeParts;
  const dateMatch = /^(\d{1,2})-(\d{1,2})$/.exec(dateLabel);
  let year = created.getFullYear();
  let month = created.getMonth();
  let day = created.getDate();
  if (dateMatch) {
    month = Number(dateMatch[1]) - 1;
    day = Number(dateMatch[2]);
  }
  let candidate = new Date(year, month, day, hours, minutes, seconds).getTime();
  if (!Number.isFinite(candidate)) return Number.NaN;
  if (candidate < created.getTime() - 30 * DAY_MS) {
    year += 1;
    candidate = new Date(year, month, day, hours, minutes, seconds).getTime();
  }
  return candidate;
};

/**
 * 首次干预时长（分钟）：createdAt → 时间线中「人工确认 / 自动处置 / 派单」首个已完成节点。
 */
export const firstActionMinutes = (event: SecurityEvent): number | null => {
  const node = event.timeline.find(
    (item) =>
      item.done !== false &&
      FIRST_ACTION_KEYWORDS.some((keyword) => item.title.includes(keyword)),
  );
  if (!node) return null;
  const triggeredAt = new Date(event.createdAt).getTime();
  const actionAt = parseNodeTimestamp(event, node.date, node.time);
  if (!Number.isFinite(actionAt)) return null;
  const minutes = (actionAt - triggeredAt) / MINUTE_MS;
  return minutes > 0 && minutes < 240 ? minutes : null;
};

const validResponseMinutes = (events: SecurityEvent[]): number[] =>
  events
    .map((event) => firstActionMinutes(event))
    .filter((value): value is number => value !== null);

const gradeOf = (
  closeRate: number | null,
  falseAlarmRate: number | null,
  avgResponse: number | null,
): CampusGrade => {
  if (
    (closeRate !== null && closeRate < 80) ||
    (falseAlarmRate !== null && falseAlarmRate >= 25)
  ) {
    return 'risk';
  }
  if (
    (closeRate !== null && closeRate < 92) ||
    (falseAlarmRate !== null && falseAlarmRate >= 12) ||
    (avgResponse !== null && avgResponse > 3)
  ) {
    return 'watch';
  }
  return 'good';
};

interface StatCore {
  total: number;
  monthCount: number;
  prevMonthCount: number;
  monthDelta: number | null;
  avgResponse: number | null;
  responseSamples: number;
  closeRate: number | null;
  falseAlarmRate: number | null;
  closedCount: number;
  finishedCount: number;
  falseAlarmCount: number;
  activeCount: number;
  l3Count: number;
  todayCount: number;
}

const summarize = (scoped: SecurityEvent[], now: Date): StatCore => {
  const currentMonth = monthKey(now);
  const prevMonthDate = new Date(now.getFullYear(), now.getMonth() - 1, 1);
  const prevMonth = monthKey(prevMonthDate);

  const monthCount = scoped.filter(
    (event) => monthKey(new Date(event.createdAt)) === currentMonth,
  ).length;
  const prevMonthCount = scoped.filter(
    (event) => monthKey(new Date(event.createdAt)) === prevMonth,
  ).length;

  const finished = scoped.filter((event) =>
    FINISHED_STATUSES.includes(event.status),
  );
  const closedCount = scoped.filter(
    (event) => event.status === 'closed' || event.status === 'cleared',
  ).length;
  const falseAlarmCount = scoped.filter(
    (event) => event.status === 'false_alarm',
  ).length;

  const samples = validResponseMinutes(scoped);
  const avg = average(samples);

  const todayStart = startOfDay(now);
  const todayCount = scoped.filter(
    (event) => new Date(event.createdAt).getTime() >= todayStart,
  ).length;

  return {
    total: scoped.length,
    monthCount,
    prevMonthCount,
    monthDelta: prevMonthCount === 0 ? null : monthCount - prevMonthCount,
    avgResponse: avg === null ? null : round1(avg),
    responseSamples: samples.length,
    closeRate: toPercent(closedCount, finished.length),
    falseAlarmRate: toPercent(falseAlarmCount, scoped.length),
    closedCount,
    finishedCount: finished.length,
    falseAlarmCount,
    activeCount: scoped.filter((event) => ACTIVE_STATUSES.includes(event.status))
      .length,
    l3Count: scoped.filter((event) => event.level === 'L3').length,
    todayCount,
  };
};

export const summarizeCampus = (
  campus: Campus,
  events: SecurityEvent[],
  now: Date,
): CampusStat => {
  const scoped = events.filter((event) => event.campusId === campus.id);
  const core = summarize(scoped, now);
  return {
    campusId: campus.id,
    campusName: campus.name,
    shortName: campus.shortName,
    ...core,
    grade: gradeOf(core.closeRate, core.falseAlarmRate, core.avgResponse),
  };
};

export const summarizeAll = (
  events: SecurityEvent[],
  now: Date,
): CampusStat => {
  const core = summarize(events, now);
  return {
    campusId: 'all',
    campusName: '全部校区',
    shortName: '全部',
    ...core,
    grade: gradeOf(core.closeRate, core.falseAlarmRate, core.avgResponse),
  };
};

export const buildCampusStats = (
  campuses: Campus[],
  events: SecurityEvent[],
  now: Date,
): CampusStat[] => campuses.map((campus) => summarizeCampus(campus, events, now));

const windowResponseAverage = (
  events: SecurityEvent[],
  from: number,
  to: number,
): number | null => {
  const scoped = events.filter((event) => {
    const time = new Date(event.createdAt).getTime();
    return time >= from && time < to;
  });
  return average(validResponseMinutes(scoped));
};

const windowCloseRate = (
  events: SecurityEvent[],
  from: number,
  to: number,
): number | null => {
  const scoped = events.filter((event) => {
    const time = new Date(event.createdAt).getTime();
    return time >= from && time < to;
  });
  const finished = scoped.filter((event) =>
    FINISHED_STATUSES.includes(event.status),
  );
  const closed = scoped.filter(
    (event) => event.status === 'closed' || event.status === 'cleared',
  ).length;
  return toPercent(closed, finished.length);
};

export const buildOverview = (
  campuses: Campus[],
  events: SecurityEvent[],
  devices: SecurityDevice[],
  now: Date,
): OverviewStat => {
  const nowTs = now.getTime();
  const allSamples = validResponseMinutes(events);
  const overallAvg = average(allSamples);
  const finished = events.filter((event) =>
    FINISHED_STATUSES.includes(event.status),
  );
  const closed = events.filter(
    (event) => event.status === 'closed' || event.status === 'cleared',
  ).length;

  const recentAvg = windowResponseAverage(
    events,
    nowTs - 7 * DAY_MS,
    nowTs + DAY_MS,
  );
  const previousAvg = windowResponseAverage(
    events,
    nowTs - 14 * DAY_MS,
    nowTs - 7 * DAY_MS,
  );
  const responseDelta =
    recentAvg !== null && previousAvg !== null
      ? round1((recentAvg - previousAvg) * 60)
      : null;

  const currentRate = windowCloseRate(events, nowTs - 30 * DAY_MS, nowTs + DAY_MS);
  const previousRate = windowCloseRate(
    events,
    nowTs - 60 * DAY_MS,
    nowTs - 30 * DAY_MS,
  );

  const monthStat = summarize(events, now);

  return {
    campusCount: campuses.length,
    deviceCount: devices.length,
    onlineDeviceCount: devices.filter((device) => device.status === 'online')
      .length,
    avgFirstActionSeconds:
      overallAvg === null ? null : Math.round(overallAvg * 60),
    responseSamples: allSamples.length,
    responseDeltaSeconds: responseDelta,
    responseTrend:
      responseDelta === null || Math.abs(responseDelta) < 5
        ? 'flat'
        : responseDelta > 0
          ? 'up'
          : 'down',
    closeRate: toPercent(closed, finished.length),
    finishedCount: finished.length,
    closeRateDelta:
      currentRate !== null && previousRate !== null
        ? round1(currentRate - previousRate)
        : null,
    monthCount: monthStat.monthCount,
    monthDelta: monthStat.monthDelta,
  };
};

const buildBuckets = (
  now: Date,
  granularity: 'week' | 'day',
  count: number,
): TrendBucket[] => {
  const step = granularity === 'week' ? 7 * DAY_MS : DAY_MS;
  const anchor =
    granularity === 'week' ? startOfWeek(now) : startOfDay(now);
  const buckets: TrendBucket[] = [];
  for (let index = count - 1; index >= 0; index -= 1) {
    const start = anchor - index * step;
    const date = new Date(start);
    buckets.push({
      start,
      end: start + step,
      label:
        granularity === 'week'
          ? `${date.getMonth() + 1}月${date.getDate()}日`
          : `${date.getMonth() + 1}/${date.getDate()}`,
    });
  }
  return buckets;
};

/**
 * 响应时长趋势：默认按周聚合最近 8 周；若事件覆盖范围不足 3 周，
 * 退化为按日聚合最近 8 天（不补点、不外推）。
 */
export const buildResponseTrend = (
  events: SecurityEvent[],
  campuses: Campus[],
  now: Date,
  bucketCount = 8,
): ResponseTrend => {
  const timestamps = events.map((event) => new Date(event.createdAt).getTime());
  const spanDays =
    timestamps.length === 0
      ? 0
      : (Math.max(...timestamps) - Math.min(...timestamps)) / DAY_MS;
  const granularity: 'week' | 'day' = spanDays >= 21 ? 'week' : 'day';
  const buckets = buildBuckets(now, granularity, bucketCount);

  const series: TrendSeries[] = campuses.map((campus, index) => {
    const scoped = events.filter((event) => event.campusId === campus.id);
    const data = buckets.map((bucket) => {
      const inBucket = scoped.filter((event) => {
        const time = new Date(event.createdAt).getTime();
        return time >= bucket.start && time < bucket.end;
      });
      const avg = average(validResponseMinutes(inBucket));
      return avg === null ? null : round1(avg);
    });
    return {
      name: campus.shortName,
      color: TREND_COLORS[index % TREND_COLORS.length],
      data,
    };
  });

  return {
    granularity,
    labels: buckets.map((bucket) => bucket.label),
    series,
    caption:
      granularity === 'week'
        ? '近 8 周平均首次干预时长（分钟）'
        : '事件覆盖不足 3 周，按日聚合最近 8 天（分钟）',
  };
};

export const formatPercent = (value: number | null): string =>
  value === null ? '—' : `${value.toFixed(1)}%`;

export const formatDuration = (minutes: number | null): string => {
  if (minutes === null) return '—';
  if (minutes < 1) return `${Math.round(minutes * 60)} 秒`;
  return `${minutes.toFixed(1)} 分钟`;
};

export const formatDelta = (value: number | null, unit = ''): string => {
  if (value === null || value === 0) return '—';
  const sign = value > 0 ? '+' : '';
  return `${sign}${value.toFixed(0)}${unit}`;
};

export const formatDay = (value: string): string => {
  const date = new Date(value);
  return `${date.getMonth() + 1} 月 ${date.getDate()} 日`;
};

export const buildCampusSuggestions = (stats: CampusStat[]): string[] => {
  const suggestions: string[] = [];
  stats.forEach((stat) => {
    if (stat.falseAlarmRate !== null && stat.falseAlarmRate >= 12) {
      suggestions.push(
        `${stat.shortName}误报率 ${formatPercent(stat.falseAlarmRate)}，建议复核镜头遮挡、蒸汽与飞虫类干扰源。`,
      );
    }
    if (stat.avgResponse !== null && stat.avgResponse > 2) {
      suggestions.push(
        `${stat.shortName}平均首次干预 ${formatDuration(stat.avgResponse)}，建议在高峰时段前置巡检岗位。`,
      );
    }
    if (stat.closeRate !== null && stat.closeRate < 92) {
      suggestions.push(
        `${stat.shortName}闭环率 ${formatPercent(stat.closeRate)}，建议对处置中事件建立超时提醒。`,
      );
    }
    if (stat.activeCount > 0) {
      suggestions.push(
        `${stat.shortName}仍有 ${stat.activeCount} 条事件待处置，请学校安全负责人跟进确认。`,
      );
    }
  });
  if (suggestions.length === 0) {
    const best = stats.reduce<CampusStat | null>(
      (acc, stat) =>
        acc === null || (stat.closeRate ?? 0) > (acc.closeRate ?? 0) ? stat : acc,
      null,
    );
    suggestions.push(
      `${best?.shortName ?? '各校区'}各项指标处于达标区间，建议保持现有值守频次并按周复盘。`,
    );
  }
  return suggestions.slice(0, 5);
};

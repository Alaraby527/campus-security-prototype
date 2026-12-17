import type {
  AlarmLevel,
  Campus,
  DrillRecord,
  EmergencyPlan,
  EventType,
  SecurityEvent,
} from '@/store/types';

export interface TimeBucket {
  key: string;
  label: string;
  range: string;
  startHour: number;
  endHour: number;
}

/** 楼栋 × 时段的固定时段桶 */
export const TIME_BUCKETS: TimeBucket[] = [
  { key: 'h00', label: '00-06', range: '00:00 - 05:59', startHour: 0, endHour: 6 },
  { key: 'h06', label: '06-09', range: '06:00 - 08:59', startHour: 6, endHour: 9 },
  { key: 'h09', label: '09-12', range: '09:00 - 11:59', startHour: 9, endHour: 12 },
  { key: 'h12', label: '12-15', range: '12:00 - 14:59', startHour: 12, endHour: 15 },
  { key: 'h15', label: '15-18', range: '15:00 - 17:59', startHour: 15, endHour: 18 },
  { key: 'h18', label: '18-24', range: '18:00 - 23:59', startHour: 18, endHour: 24 },
];

/** 告警等级权重：L3 = 3 / L2 = 2 / L1 = 1 */
export const LEVEL_WEIGHTS: Record<AlarmLevel, number> = { L1: 1, L2: 2, L3: 3 };

/** 演练对所在楼栋的加权 */
export const DRILL_BONUS = 2;

export const bucketIndexOfHour = (hour: number): number => {
  const index = TIME_BUCKETS.findIndex(
    (bucket) => hour >= bucket.startHour && hour < bucket.endHour,
  );
  return index < 0 ? TIME_BUCKETS.length - 1 : index;
};

export const bucketIndexOfDate = (value: string): number =>
  bucketIndexOfHour(new Date(value).getHours());

/** 由加权分值推导风险等级 */
export const riskTier = (score: number): AlarmLevel => {
  if (score >= 12) return 'L3';
  if (score >= 5) return 'L2';
  return 'L1';
};

export const RISK_LABELS: Record<AlarmLevel, string> = {
  L1: '低风险',
  L2: '中风险',
  L3: '高风险',
};

export interface RiskCell {
  building: string;
  bucket: number;
  score: number;
  count: number;
  drillBonus: number;
}

export interface BucketSummary {
  index: number;
  label: string;
  range: string;
  score: number;
  count: number;
  tier: AlarmLevel;
  topBuilding: string;
}

export interface BuildingSummary {
  name: string;
  score: number;
  count: number;
  tier: AlarmLevel;
  latestAt: string;
  latestArea: string;
}

export interface RiskModel {
  buildings: string[];
  cells: RiskCell[];
  maxScore: number;
  buckets: BucketSummary[];
  buildingSummaries: BuildingSummary[];
  totalEvents: number;
}

export interface RiskInput {
  events: SecurityEvent[];
  campuses: Campus[];
  campusId: string;
  drills: DrillRecord[];
  plans: EmergencyPlan[];
}

const DRILL_PLAN_TYPES: Record<DrillRecord['type'], EventType[]> = {
  fire: ['fire', 'smoke'],
  evacuation: ['crowd', 'fall'],
  defense: ['conflict', 'vehicle_intrusion', 'intrusion'],
};

export const buildRiskModel = ({
  events,
  campuses,
  campusId,
  drills,
  plans,
}: RiskInput): RiskModel => {
  const scopedCampus =
    campusId === 'all'
      ? null
      : campuses.find((campus) => campus.id === campusId) ?? null;

  const scoredEvents = events.filter((event) => event.status !== 'false_alarm');

  const buildings: string[] = [];
  const pushBuilding = (name: string): void => {
    if (name && !buildings.includes(name)) buildings.push(name);
  };

  if (scopedCampus) {
    scopedCampus.buildings.forEach((building) => pushBuilding(building.name));
  }
  scoredEvents.forEach((event) => pushBuilding(event.buildingName));
  if (!scopedCampus) {
    campuses.forEach((campus) =>
      campus.buildings.forEach((building) => pushBuilding(building.name)),
    );
  }

  const cellMap = new Map<string, RiskCell>();
  const cellKey = (building: string, bucket: number): string =>
    `${building}|${bucket}`;

  buildings.forEach((building) => {
    TIME_BUCKETS.forEach((_, bucketIndex) => {
      cellMap.set(cellKey(building, bucketIndex), {
        building,
        bucket: bucketIndex,
        score: 0,
        count: 0,
        drillBonus: 0,
      });
    });
  });

  const latestByBuilding = new Map<string, SecurityEvent>();

  scoredEvents.forEach((event) => {
    const bucket = bucketIndexOfDate(event.createdAt);
    const cell = cellMap.get(cellKey(event.buildingName, bucket));
    if (cell) {
      cell.score += LEVEL_WEIGHTS[event.level];
      cell.count += 1;
    }
    const previous = latestByBuilding.get(event.buildingName);
    if (
      !previous ||
      new Date(event.createdAt).getTime() > new Date(previous.createdAt).getTime()
    ) {
      latestByBuilding.set(event.buildingName, event);
    }
  });

  drills
    .filter((drill) => campusId === 'all' || drill.campusId === campusId)
    .forEach((drill) => {
      const bucket = bucketIndexOfDate(drill.startedAt);
      const allowedTypes = DRILL_PLAN_TYPES[drill.type];
      const matched = plans
        .filter(
          (plan) =>
            plan.campusId === drill.campusId && allowedTypes.includes(plan.type),
        )
        .map((plan) => plan.buildingName);
      const drillBuildings = Array.from(new Set(matched));
      const campus = campuses.find((item) => item.id === drill.campusId);
      const targets =
        drillBuildings.length > 0
          ? drillBuildings
          : (campus?.buildings ?? []).slice(0, 2).map((item) => item.name);
      targets.forEach((building) => {
        const cell = cellMap.get(cellKey(building, bucket));
        if (!cell) return;
        cell.score += DRILL_BONUS;
        cell.drillBonus += DRILL_BONUS;
      });
    });

  const cells = Array.from(cellMap.values());

  const buckets: BucketSummary[] = TIME_BUCKETS.map((bucket, index) => {
    const scoped = cells.filter((cell) => cell.bucket === index);
    const score = scoped.reduce((sum, cell) => sum + cell.score, 0);
    const count = scoped.reduce((sum, cell) => sum + cell.count, 0);
    const top = [...scoped].sort((a, b) => b.score - a.score)[0];
    return {
      index,
      label: bucket.label,
      range: bucket.range,
      score,
      count,
      tier: riskTier(score),
      topBuilding: top && top.count > 0 ? top.building : '',
    };
  });

  const buildingSummaries: BuildingSummary[] = buildings
    .map((name) => {
      const scoped = cells.filter((cell) => cell.building === name);
      const score = scoped.reduce((sum, cell) => sum + cell.score, 0);
      const count = scoped.reduce((sum, cell) => sum + cell.count, 0);
      const latest = latestByBuilding.get(name);
      return {
        name,
        score,
        count,
        tier: riskTier(score),
        latestAt: latest?.createdAt ?? '',
        latestArea: latest ? `${latest.floor} ${latest.areaName}` : '',
      };
    })
    .sort((a, b) => b.count - a.count || b.score - a.score);

  const maxScore = cells.reduce((max, cell) => Math.max(max, cell.score), 0);

  return {
    buildings,
    cells,
    maxScore: maxScore > 0 ? maxScore : 1,
    buckets,
    buildingSummaries,
    totalEvents: scoredEvents.length,
  };
};

const pad = (value: number): string => String(value).padStart(2, '0');

export const formatClock = (value: string): string => {
  const date = new Date(value);
  return `${pad(date.getHours())}:${pad(date.getMinutes())}`;
};

export const formatDateTime = (value: string): string => {
  const date = new Date(value);
  return `${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(
    date.getHours(),
  )}:${pad(date.getMinutes())}`;
};

export const formatDuration = (seconds: number): string => {
  const safe = Math.max(0, Math.round(seconds));
  return `${pad(Math.floor(safe / 60))}:${pad(safe % 60)}`;
};

export const isSameMonth = (value: string): boolean => {
  const date = new Date(value);
  const now = new Date();
  return (
    date.getFullYear() === now.getFullYear() &&
    date.getMonth() === now.getMonth()
  );
};

export const percent = (part: number, total: number): number =>
  total > 0 ? Math.round((part / total) * 100) : 0;

import type {
  Campus,
  PatrolMember,
  PatrolTrack,
  SecurityDevice,
  SecurityEvent,
} from '@/store/types';

export type BuildingKind = 'building' | 'track' | 'gate' | 'small';

export interface BuildingLayout {
  id: string;
  x: number;
  y: number;
  w: number;
  h: number;
  kind: BuildingKind;
}

export interface MapPoint {
  x: number;
  y: number;
}

export const VIEW_W = 160;
export const VIEW_H = 100;

export const CAMPUS_LAYOUTS: Record<string, BuildingLayout[]> = {
  c_east: [
    { id: 'b_dorm_a', x: 10, y: 12, w: 36, h: 22, kind: 'building' },
    { id: 'b_teach_b', x: 60, y: 10, w: 40, h: 24, kind: 'building' },
    { id: 'b_lab', x: 112, y: 10, w: 36, h: 26, kind: 'building' },
    { id: 'b_playground', x: 10, y: 52, w: 42, h: 32, kind: 'track' },
    { id: 'b_canteen', x: 112, y: 48, w: 36, h: 18, kind: 'building' },
    { id: 'b_power', x: 64, y: 66, w: 22, h: 14, kind: 'small' },
    { id: 'b_gate', x: 66, y: 88, w: 26, h: 8, kind: 'gate' },
    { id: 'b_periph', x: 130, y: 82, w: 22, h: 12, kind: 'small' },
  ],
  c_west: [
    { id: 'b_teach_c', x: 12, y: 12, w: 46, h: 24, kind: 'building' },
    { id: 'b_gym', x: 112, y: 10, w: 38, h: 28, kind: 'building' },
    { id: 'b_dorm_d', x: 14, y: 50, w: 36, h: 28, kind: 'building' },
    { id: 'b_canteen_w', x: 64, y: 48, w: 30, h: 20, kind: 'building' },
    { id: 'b_gate_w', x: 66, y: 88, w: 26, h: 8, kind: 'gate' },
    { id: 'b_periph_w', x: 130, y: 80, w: 22, h: 14, kind: 'small' },
  ],
  c_qiming: [
    { id: 'b_q_teach', x: 10, y: 10, w: 46, h: 24, kind: 'building' },
    { id: 'b_q_dorm', x: 96, y: 10, w: 40, h: 28, kind: 'building' },
    { id: 'b_q_canteen', x: 12, y: 52, w: 38, h: 20, kind: 'building' },
    { id: 'b_q_playground', x: 84, y: 50, w: 48, h: 30, kind: 'track' },
    { id: 'b_q_gate', x: 66, y: 88, w: 26, h: 8, kind: 'gate' },
  ],
};

/** 演示校区在真实地图上的落点（苏州工业园区），仅用于原型展示。 */
export const CAMPUS_GEO: Record<
  string,
  { center: [number, number]; spanLat: number; spanLng: number }
> = {
  c_east: { center: [31.2725, 120.7325], spanLat: 0.0036, spanLng: 0.0058 },
  c_west: { center: [31.2762, 120.7242], spanLat: 0.0036, spanLng: 0.0058 },
  c_qiming: { center: [31.2585, 120.7520], spanLat: 0.0032, spanLng: 0.0048 },
};

export const GUARD_POINTS: Record<string, MapPoint> = {
  p_li: { x: 28, y: 37 },
  p_wang: { x: 80, y: 37 },
  p_sun: { x: 98, y: 86 },
  p_zhao: { x: 35, y: 40 },
  p_zheng: { x: 32, y: 81 },
  p_chen: { x: 70, y: 80 },
  p_lin: { x: 106, y: 36 },
};

export const centerOf = (layout: BuildingLayout): MapPoint => ({
  x: layout.x + layout.w / 2,
  y: layout.y + layout.h / 2,
});

export const clamp = (value: number, min: number, max: number) =>
  Math.min(max, Math.max(min, value));

export const geoPointToLatLng = (
  campusId: string,
  x: number,
  y: number,
): [number, number] => {
  const geo = CAMPUS_GEO[campusId] ?? CAMPUS_GEO.c_east;
  return [
    geo.center[0] - ((y - VIEW_H / 2) / VIEW_H) * geo.spanLat,
    geo.center[1] + ((x - VIEW_W / 2) / VIEW_W) * geo.spanLng,
  ];
};

export const layoutToBounds = (
  campusId: string,
  layout: BuildingLayout,
): [[number, number], [number, number]] => [
  geoPointToLatLng(campusId, layout.x, layout.y),
  geoPointToLatLng(campusId, layout.x + layout.w, layout.y + layout.h),
];

export const campusBounds = (
  campusId: string,
  layouts: BuildingLayout[],
): [[number, number], [number, number]] => {
  const xs = layouts.flatMap((item) => [item.x, item.x + item.w]);
  const ys = layouts.flatMap((item) => [item.y, item.y + item.h]);
  return [
    geoPointToLatLng(campusId, Math.min(...xs) - 4, Math.min(...ys) - 4),
    geoPointToLatLng(campusId, Math.max(...xs) + 4, Math.max(...ys) + 4),
  ];
};

export const findBuildingLayoutForPoint = (
  label: string,
  layouts: BuildingLayout[],
  buildings: Campus['buildings'],
): BuildingLayout => {
  if (/门卫|门岗|校门/.test(label)) {
    const gate = layouts.find((layout) => layout.kind === 'gate');
    if (gate) return gate;
  }
  const matched = layouts.find((layout) => {
    const building = buildings.find((item) => item.id === layout.id);
    if (!building) return false;
    const short = building.name.replace(/[A-Z]\s*栋/, '').replace(/\s/g, '');
    const key = short.slice(0, 2);
    return label.includes(key);
  });
  return matched ?? layouts[0];
};

const normalize = (value: string) => value.replace(/\s/g, '');

export const guardsForBuilding = (
  building: Campus['buildings'][number],
  guards: PatrolMember[],
): PatrolMember[] => {
  const target = normalize(building.name);
  return guards.filter((member) => normalize(member.zone).includes(target));
};

export type RegionStatusKey = 'alert' | 'watch' | 'normal';

export interface RegionStatusItem {
  buildingId: string;
  buildingName: string;
  layout: BuildingLayout;
  status: RegionStatusKey;
  statusLabel: string;
  activeEvents: number;
  urgentEvents: number;
  onlineDevices: number;
  totalDevices: number;
  onlineGuards: number;
  totalGuards: number;
  missedPoints: number;
}

export const computeRegionStatuses = ({
  campusId,
  buildings,
  events,
  devices,
  guards,
  tracks,
}: {
  campusId: string;
  buildings: Campus['buildings'];
  events: SecurityEvent[];
  devices: SecurityDevice[];
  guards: PatrolMember[];
  tracks: PatrolTrack[];
}): RegionStatusItem[] => {
  const layouts = CAMPUS_LAYOUTS[campusId] ?? CAMPUS_LAYOUTS.c_east;

  return layouts.map((layout) => {
    const building = buildings.find((item) => item.id === layout.id);
    const buildingName = building?.name ?? layout.id;
    const regionEvents = events.filter(
      (event) => event.buildingId === layout.id,
    );
    const urgentEvents = regionEvents.filter(
      (event) => event.level !== 'L1',
    ).length;
    const regionDevices = devices.filter(
      (device) => device.buildingId === layout.id,
    );
    const onlineDevices = regionDevices.filter(
      (device) => device.status === 'online',
    ).length;
    const regionGuards = building ? guardsForBuilding(building, guards) : [];
    const onlineGuards = regionGuards.filter((member) => member.online).length;
    const missedPoints = tracks.reduce(
      (total, track) =>
        total +
        track.points.filter(
          (point) =>
            point.status === 'missed' &&
            findBuildingLayoutForPoint(point.label, layouts, buildings).id ===
              layout.id,
        ).length,
      0,
    );

    let status: RegionStatusKey = 'normal';
    let statusLabel = '正常';
    if (urgentEvents > 0) {
      status = 'alert';
      statusLabel = '告警中';
    } else if (
      regionEvents.length > 0 ||
      missedPoints > 0 ||
      (regionDevices.length > 0 && onlineDevices < regionDevices.length) ||
      (regionGuards.length > 0 && onlineGuards < regionGuards.length)
    ) {
      status = 'watch';
      statusLabel = '需关注';
    }

    return {
      buildingId: layout.id,
      buildingName,
      layout,
      status,
      statusLabel,
      activeEvents: regionEvents.length,
      urgentEvents,
      onlineDevices,
      totalDevices: regionDevices.length,
      onlineGuards,
      totalGuards: regionGuards.length,
      missedPoints,
    };
  });
};

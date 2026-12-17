import React from 'react';

import { cn } from '@/lib/utils';
import type { SceneKind } from '@/store/types';

type DetectionTone =
  | 'fire'
  | 'smoke'
  | 'crowd'
  | 'fall'
  | 'guard'
  | 'health'
  | 'vehicle'
  | 'conflict';

const TONE_COLOR: Record<DetectionTone, string> = {
  fire: '#ff5a4e',
  smoke: '#f5b441',
  crowd: '#4cc4ff',
  fall: '#b98cff',
  guard: '#b98cff',
  health: '#ff7676',
  vehicle: '#ffb020',
  conflict: '#ff5a4e',
};

const BOX: Record<SceneKind, { left: string; top: string; width: string; height: string }> = {
  corridor: { left: '36%', top: '36%', width: '24%', height: '38%' },
  stairs: { left: '28%', top: '40%', width: '40%', height: '36%' },
  canteen: { left: '22%', top: '44%', width: '34%', height: '28%' },
  lab: { left: '38%', top: '38%', width: '28%', height: '32%' },
  gate: { left: '32%', top: '32%', width: '24%', height: '42%' },
  guard: { left: '34%', top: '34%', width: '28%', height: '44%' },
  perimeter: { left: '26%', top: '42%', width: '44%', height: '34%' },
  playground: { left: '34%', top: '44%', width: '22%', height: '30%' },
  power: { left: '36%', top: '34%', width: '26%', height: '40%' },
  dorm: { left: '30%', top: '36%', width: '26%', height: '40%' },
};

const SCENE_FILES: Record<SceneKind, string> = {
  corridor: 'corridor',
  stairs: 'stairs',
  canteen: 'canteen',
  lab: 'lab',
  gate: 'gate',
  guard: 'guard',
  perimeter: 'perimeter',
  playground: 'playground',
  power: 'power',
  dorm: 'dorm',
};

const photoFileFor = (
  scene: SceneKind,
  detection?: CameraSceneProps['detection'],
): string => {
  const label = detection?.label ?? '';
  const tone = detection?.tone;

  if (scene === 'guard') {
    if (label.includes('玩手机')) return 'guard-phone';
    if (label.includes('无人') || label.includes('离岗') || label.includes('脱岗')) return 'guard-absent';
    if (label.includes('身体异常') || label.includes('倒地')) return 'guard-health';
    return 'guard';
  }

  if (tone === 'fire' || tone === 'smoke' || label.includes('烟雾') || label.includes('明火') || label.includes('设备异常')) {
    if (scene === 'power') return 'power-fire';
    if (scene === 'lab') return 'lab-fire';
    if (scene === 'perimeter') return 'perimeter-smoke';
    if (scene === 'canteen') return 'canteen-smoke';
    if (scene === 'corridor' || scene === 'dorm' || scene === 'stairs') return 'corridor-smoke';
  }

  if (tone === 'vehicle' || label.includes('车辆')) {
    return label.includes('闯入') || label.includes('冲撞') ? 'gate-collision' : 'gate-vehicle';
  }

  if (label.includes('可疑人员') || (label.includes('闯入') && !label.includes('车辆'))) {
    return 'gate-intrusion';
  }

  if (tone === 'crowd' || label.includes('人群')) {
    if (scene === 'stairs') return 'stairs-crowd';
    if (scene === 'canteen') return 'canteen-crowd';
    if (scene === 'gate') return 'gate-crowd';
  }

  if (tone === 'conflict' || label.includes('冲突')) {
    if (scene === 'canteen') return 'canteen-conflict';
    if (scene === 'gate') return 'gate-intrusion';
  }

  if (tone === 'fall' || label.includes('跌倒')) {
    if (scene === 'playground') return 'playground-fall';
  }

  return SCENE_FILES[scene];
};

const SceneArt: React.FC<{ scene: SceneKind }> = ({ scene }) => {
  switch (scene) {
    case 'corridor':
      return (
        <g>
          <path d="M0 180 L118 66 L202 66 L320 180 Z" fill="#13262a" />
          <path d="M118 66 L118 0 L202 0 L202 66 Z" fill="#0b181a" />
          <path d="M0 0 L118 66 M320 0 L202 66" stroke="#23393c" strokeWidth="1.5" />
          <rect x="18" y="88" width="26" height="70" fill="#1c3235" opacity="0.85" />
          <rect x="58" y="76" width="22" height="52" fill="#1c3235" opacity="0.85" />
          <rect x="262" y="88" width="26" height="70" fill="#1c3235" opacity="0.85" />
          <rect x="234" y="76" width="22" height="52" fill="#1c3235" opacity="0.85" />
          <rect x="130" y="28" width="60" height="5" fill="#2f544f" />
          <rect x="130" y="52" width="60" height="4" fill="#243f3c" />
          <rect x="150" y="66" width="20" height="114" fill="#1a3033" opacity="0.5" />
          <path d="M118 66 L0 180 M202 66 L320 180" stroke="#2b4649" strokeWidth="1" />
        </g>
      );
    case 'stairs':
      return (
        <g>
          <rect x="0" y="0" width="320" height="180" fill="#0c191b" />
          <path d="M0 180 L70 120 L250 120 L320 180 Z" fill="#152a2c" />
          <path d="M70 120 L120 40 L200 40 L250 120 Z" fill="#1a3134" />
          {[0, 1, 2, 3, 4, 5].map((index) => (
            <rect
              key={index}
              x={70 + index * 8}
              y={112 - index * 12}
              width={180 - index * 16}
              height="7"
              fill="#26454a"
            />
          ))}
          <path d="M64 118 L114 34 M258 118 L208 34" stroke="#35605f" strokeWidth="2.5" />
          <path d="M58 118 L108 32 M264 118 L214 32" stroke="#284c4c" strokeWidth="1" />
          <rect x="120" y="18" width="80" height="4" fill="#2c4f4d" />
        </g>
      );
    case 'canteen':
      return (
        <g>
          <rect x="0" y="0" width="320" height="180" fill="#0c191b" />
          <rect x="0" y="0" width="320" height="58" fill="#122427" />
          <rect x="0" y="58" width="320" height="122" fill="#162b2c" />
          {[0, 1, 2].map((row) =>
            [0, 1, 2].map((col) => (
              <g key={`${row}-${col}`}>
                <ellipse
                  cx={56 + col * 104}
                  cy={92 + row * 34}
                  rx={34 - row * 3}
                  ry={9 - row}
                  fill="#28474a"
                />
                <ellipse
                  cx={56 + col * 104}
                  cy={90 + row * 34}
                  rx={26 - row * 2}
                  ry={5}
                  fill="#1d393c"
                />
              </g>
            )),
          )}
          <rect x="0" y="52" width="320" height="8" fill="#1f3a3c" />
          <rect x="118" y="20" width="84" height="18" fill="#234043" />
          <rect x="128" y="24" width="64" height="4" fill="#33605a" />
        </g>
      );
    case 'lab':
      return (
        <g>
          <rect x="0" y="0" width="320" height="180" fill="#0b1719" />
          <rect x="0" y="112" width="320" height="68" fill="#16292c" />
          <rect x="24" y="96" width="120" height="18" fill="#26454a" />
          <rect x="176" y="96" width="120" height="18" fill="#26454a" />
          <rect x="30" y="114" width="6" height="46" fill="#1d373b" />
          <rect x="132" y="114" width="6" height="46" fill="#1d373b" />
          <rect x="182" y="114" width="6" height="46" fill="#1d373b" />
          <rect x="284" y="114" width="6" height="46" fill="#1d373b" />
          <rect x="244" y="18" width="60" height="70" fill="#1a3033" />
          {[0, 1, 2].map((index) => (
            <rect
              key={index}
              x={248 + index * 18}
              y={64 + (index % 2) * 6}
              width="8"
              height={16 - (index % 2) * 4}
              fill={index === 1 ? '#6d8f5c' : '#3a5f63'}
            />
          ))}
          <rect x="44" y="78" width="8" height="16" fill="#4c7a72" />
          <rect x="62" y="82" width="10" height="12" fill="#3c6660" />
          <rect x="148" y="14" width="4" height="40" fill="#2a4a4b" />
          <rect x="140" y="12" width="20" height="6" fill="#2f5552" />
        </g>
      );
    case 'gate':
      return (
        <g>
          <rect x="0" y="0" width="320" height="180" fill="#0d1a1d" />
          <rect x="0" y="0" width="320" height="66" fill="#13272a" />
          <path d="M86 66 L234 66 L320 180 L0 180 Z" fill="#15292b" />
          <path d="M150 66 L140 180 M170 66 L180 180" stroke="#355455" strokeWidth="2" />
          <rect x="62" y="34" width="18" height="86" fill="#24403f" />
          <rect x="240" y="34" width="18" height="86" fill="#24403f" />
          <rect x="80" y="52" width="66" height="5" fill="#3d6a62" />
          <rect x="146" y="52" width="94" height="5" fill="#3d6a62" />
          <rect x="92" y="18" width="136" height="12" fill="#1c3335" />
          <rect x="0" y="66" width="320" height="3" fill="#223f41" />
        </g>
      );
    case 'guard':
      return (
        <g>
          <rect x="0" y="0" width="320" height="180" fill="#0c191b" />
          <rect x="0" y="0" width="320" height="118" fill="#13272a" />
          <rect x="222" y="24" width="76" height="58" fill="#0a1a24" />
          <rect x="222" y="24" width="76" height="58" fill="none" stroke="#2b4649" strokeWidth="2" />
          <path d="M260 24 L260 82 M222 53 L298 53" stroke="#2b4649" strokeWidth="1.5" />
          <circle cx="248" cy="38" r="3" fill="#3d5f5c" />
          <rect x="54" y="120" width="212" height="14" fill="#24403f" />
          <rect x="62" y="134" width="8" height="38" fill="#1a3033" />
          <rect x="250" y="134" width="8" height="38" fill="#1a3033" />
          <rect x="188" y="94" width="42" height="26" fill="#16323a" stroke="#2b4649" strokeWidth="1.5" />
          <rect x="194" y="100" width="30" height="3" fill="#3d6a62" />
          <rect x="194" y="106" width="20" height="3" fill="#2b5550" />
          <rect x="92" y="92" width="44" height="34" fill="#1d3437" />
          <circle cx="120" cy="78" r="13" fill="#2f4c4a" />
          <path d="M100 120 Q120 94 140 120 Z" fill="#2a4744" />
          <rect x="110" y="64" width="20" height="5" fill="#1f3a3c" />
          <rect x="14" y="30" width="40" height="16" fill="#1b3135" />
          <rect x="20" y="35" width="28" height="3" fill="#3d6a62" />
        </g>
      );
    case 'perimeter':
      return (
        <g>
          <rect x="0" y="0" width="320" height="180" fill="#0b1719" />
          <rect x="0" y="0" width="320" height="96" fill="#0f2024" />
          <circle cx="56" cy="34" r="2" fill="#4f8f6a" opacity="0.7" />
          <circle cx="104" cy="22" r="1.5" fill="#4f8f6a" opacity="0.5" />
          <circle cx="286" cy="40" r="1.5" fill="#4f8f6a" opacity="0.5" />
          <rect x="0" y="96" width="320" height="50" fill="#1b3135" />
          <path d="M0 112 L320 112 M0 128 L320 128" stroke="#24403f" strokeWidth="1" />
          {[0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11].map((index) => (
            <rect
              key={index}
              x={8 + index * 27}
              y="70"
              width="3"
              height="26"
              fill="#2b4649"
            />
          ))}
          <path d="M0 70 L320 70" stroke="#2b4649" strokeWidth="2" />
          <rect x="122" y="100" width="34" height="42" fill="#22403f" />
          <rect x="162" y="108" width="38" height="34" fill="#1d3437" />
          <path d="M118 100 L139 88 L160 100 Z" fill="#2b4c49" />
          <rect x="0" y="146" width="320" height="34" fill="#0e1e20" />
          <path d="M0 154 L320 150" stroke="#233b3b" strokeWidth="1.5" />
        </g>
      );
    case 'playground':
      return (
        <g>
          <rect x="0" y="0" width="320" height="180" fill="#0d1a1c" />
          <rect x="0" y="100" width="320" height="80" fill="#1a2f2b" />
          <ellipse cx="160" cy="118" rx="150" ry="46" fill="#25403a" />
          <ellipse cx="160" cy="118" rx="126" ry="34" fill="#1c332f" />
          <ellipse cx="160" cy="118" rx="100" ry="24" fill="#223c35" />
          <path d="M0 168 L320 168" stroke="#3a5a52" strokeWidth="2" />
          <path d="M0 160 L320 160" stroke="#2c4a45" strokeWidth="1" />
          <rect x="222" y="60" width="4" height="46" fill="#2a4744" />
          <rect x="206" y="56" width="40" height="8" fill="#31524d" />
        </g>
      );
    case 'power':
      return (
        <g>
          <rect x="0" y="0" width="320" height="180" fill="#0b1618" />
          <rect x="0" y="0" width="320" height="26" fill="#152527" />
          <rect x="0" y="26" width="320" height="154" fill="#101f22" />
          {[0, 1, 2, 3].map((index) => (
            <g key={index}>
              <rect
                x={18 + index * 76}
                y={44 + (index % 2) * 8}
                width="58"
                height="104"
                fill="#1b3135"
              />
              <rect
                x={26 + index * 76}
                y={52 + (index % 2) * 8}
                width="42"
                height="14"
                fill="#29474b"
              />
              {[0, 1, 2].map((dot) => (
                <circle
                  key={dot}
                  cx={32 + index * 76}
                  cy={80 + dot * 10 + (index % 2) * 8}
                  r="2"
                  fill={dot === 0 ? '#4f8f6a' : '#375f62'}
                />
              ))}
            </g>
          ))}
          <path d="M0 152 L320 148 M0 160 L320 156" stroke="#3a5a55" strokeWidth="3" />
          <path d="M0 166 L320 162" stroke="#27403f" strokeWidth="2" />
        </g>
      );
    case 'dorm':
    default:
      return (
        <g>
          <rect x="0" y="0" width="320" height="180" fill="#0c191b" />
          <path d="M0 180 L96 74 L224 74 L320 180 Z" fill="#14282a" />
          {[0, 1, 2, 3].map((index) => (
            <g key={index}>
              <rect
                x={22 + index * 76}
                y={54 + (index % 2) * 12}
                width="44"
                height="76"
                fill="#1d3437"
              />
              <rect
                x={28 + index * 76}
                y={62 + (index % 2) * 12}
                width="32"
                height="34"
                fill="#28474a"
              />
              <circle cx={52 + index * 76} cy={112 + (index % 2) * 12} r="2" fill="#4b7268" />
            </g>
          ))}
          <rect x="128" y="20" width="64" height="5" fill="#2c4c4b" />
        </g>
      );
  }
};

interface CameraSceneProps {
  scene: SceneKind;
  code?: string;
  className?: string;
  detection?: {
    label: string;
    tone: DetectionTone;
    confidence?: number;
  };
  timestamp?: string;
  offline?: boolean;
  offlineLabel?: string;
  live?: boolean;
  compact?: boolean;
  /** 在目标区域上叠加隐私遮罩，用于监控墙与证据片段脱敏预览。 */
  privacyMask?: boolean;
}

export const CameraScene: React.FC<CameraSceneProps> = ({
  scene,
  code = 'CAM',
  className,
  detection,
  timestamp = '12:04:18',
  offline = false,
  offlineLabel = '信号丢失',
  live = false,
  compact = false,
  privacyMask = false,
}) => {
  const box = BOX[scene];
  const color = detection ? TONE_COLOR[detection.tone] : '#7d8f8d';
  const [failedPhoto, setFailedPhoto] = React.useState<string | null>(null);
  const photoFile = photoFileFor(scene, detection);
  const base = import.meta.env.BASE_URL || '/';
  const photoUrl = `${base}${base.endsWith('/') ? '' : '/'}scenes/${photoFile}.jpg`;
  const showPhoto = failedPhoto !== photoFile;
  const masked = privacyMask && !offline;

  return (
    <div
      className={cn(
        'relative aspect-video overflow-hidden rounded-md border border-border/70 bg-[#0b1220]',
        className,
      )}
    >
      {showPhoto ? (
        <>
          <img
            src={photoUrl}
            alt=""
            aria-hidden
            className="absolute inset-0 h-full w-full object-cover brightness-[0.92] contrast-[1.05] saturate-[0.82]"
            onError={() => setFailedPhoto(photoFile)}
          />
          <div className="pointer-events-none absolute inset-0 bg-gradient-to-b from-slate-950/10 via-transparent to-slate-950/40" />
          <div
            className="pointer-events-none absolute inset-0"
            style={{
              background:
                'radial-gradient(ellipse at 50% 45%, transparent 52%, rgba(0,0,0,0.42) 100%)',
            }}
          />
        </>
      ) : (
      <svg
        viewBox="0 0 320 180"
        className="h-full w-full opacity-95"
        preserveAspectRatio="xMidYMid slice"
        aria-hidden
      >
        <defs>
          <radialGradient id="vignette" cx="50%" cy="45%" r="75%">
            <stop offset="55%" stopColor="#000" stopOpacity="0" />
            <stop offset="100%" stopColor="#000" stopOpacity="0.55" />
          </radialGradient>
          <linearGradient id="nightTint" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#2b6f63" stopOpacity="0.16" />
            <stop offset="100%" stopColor="#0b2a2c" stopOpacity="0.4" />
          </linearGradient>
        </defs>
        <SceneArt scene={scene} />
        <rect x="0" y="0" width="320" height="180" fill="url(#nightTint)" />
        <rect x="0" y="0" width="320" height="180" fill="url(#vignette)" />
      </svg>
      )}

      <div className="scanlines pointer-events-none absolute inset-0 opacity-45" />

      {masked ? (
        <div
          className="privacy-mask pointer-events-none absolute z-[1] flex items-center justify-center overflow-hidden rounded-sm border border-primary/35"
          style={{
            left: box.left,
            top: box.top,
            width: box.width,
            height: box.height,
          }}
          role="img"
          aria-label="隐私遮罩，目标区域已脱敏"
        >
          <span className="rounded-sm bg-background/75 px-1.5 py-0.5 text-[10px] font-medium text-foreground/85">
            已脱敏
          </span>
        </div>
      ) : null}

      {!offline ? (
        <>
          {detection ? (
            <div
              className="pointer-events-none absolute z-[2] border-2"
              style={{
                left: box.left,
                top: box.top,
                width: box.width,
                height: box.height,
                borderColor: color,
                boxShadow: `0 0 18px ${color}33`,
              }}
            >
              <span
                className="absolute -top-5 left-0 whitespace-nowrap px-1 text-[10px] font-medium leading-4 tnum"
                style={{ backgroundColor: color, color: '#08100f' }}
              >
                {detection.label}
                {typeof detection.confidence === 'number'
                  ? ` ${detection.confidence.toFixed(2)}`
                  : ''}
              </span>
              <span
                className="absolute -bottom-px -right-px h-2 w-2"
                style={{ backgroundColor: color }}
              />
            </div>
          ) : null}
          {live ? (
            <div className="sweep-line pointer-events-none absolute inset-x-0 top-0 h-10 bg-gradient-to-b from-primary/0 via-primary/[0.07] to-primary/0" />
          ) : null}
        </>
      ) : (
        <div className="absolute inset-0 flex flex-col items-center justify-center gap-1 bg-background/70 text-muted-foreground">
          <span className="text-[11px]">{offlineLabel}</span>
        </div>
      )}

      {!compact ? (
        <>
          <div className="pointer-events-none absolute left-2 top-2 flex items-center gap-1.5 text-[10px] text-white/70 tnum">
            {live ? (
              <>
                <span className="live-dot inline-block h-1.5 w-1.5 rounded-full bg-status-l3" />
                <span>REC</span>
              </>
            ) : null}
          </div>
          <div className="pointer-events-none absolute right-2 top-2 text-[10px] text-white/55 tnum">
            {timestamp}
          </div>
          <div className="pointer-events-none absolute bottom-2 left-2 rounded-sm bg-black/45 px-1.5 py-0.5 text-[10px] text-white/70">
            {code}
          </div>
          <span className="pointer-events-none absolute bottom-2 right-2 h-3 w-3 border-b border-r border-white/25" />
          <span className="pointer-events-none absolute left-2 top-8 h-3 w-3 border-l border-t border-white/25" />
        </>
      ) : null}
    </div>
  );
};

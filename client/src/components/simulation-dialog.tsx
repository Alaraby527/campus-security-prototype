import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  ArrowRight,
  Car,
  CloudFog,
  Flame,
  Gauge,
  HeartPulse,
  Moon,
  Radio,
  Smartphone,
  Swords,
  Thermometer,
  UserX,
  Users,
} from 'lucide-react';
import { toast } from 'sonner';

import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { useAppStore } from '@/store/app-store';
import type { EventType, GuardReminderType } from '@/store/types';

interface SimulationDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

const SCENARIO_GROUPS = [
  '场景一 · 保安在岗与健康',
  '场景二 · 火灾（校内 / 校园外围）',
  '场景三 · 人员密集与冲突',
  '场景四 · 异常车辆',
] as const;

type ScenarioGroup = (typeof SCENARIO_GROUPS)[number];

const SCENARIOS: {
  type: EventType;
  buildingId: string;
  group: ScenarioGroup;
  title: string;
  location: string;
  level: 'L1' | 'L2' | 'L3';
  description: string;
  icon: React.ReactNode;
}[] = [
  {
    type: 'guard_sleep',
    buildingId: 'b_gate',
    group: '场景一 · 保安在岗与健康',
    title: '门卫室睡岗',
    location: '东校区 校门 门卫室值班岗',
    level: 'L2',
    description: '门卫好像睡着了，先提醒本人，可申请异议',
    icon: <Moon className="size-4" />,
  },
  {
    type: 'guard_phone',
    buildingId: 'b_gate',
    group: '场景一 · 保安在岗与健康',
    title: '值班玩手机',
    location: '东校区 校门 门卫室值班岗',
    level: 'L2',
    description: '门卫一直低头看手机，先提醒本人，可申请异议',
    icon: <Smartphone className="size-4" />,
  },
  {
    type: 'guard_absent',
    buildingId: 'b_gate',
    group: '场景一 · 保安在岗与健康',
    title: '值班岗脱岗',
    location: '东校区 校门 门卫室值班岗',
    level: 'L2',
    description: '值班室看不到人，先提醒本人，超时再上报',
    icon: <UserX className="size-4" />,
  },
  {
    type: 'health_risk',
    buildingId: 'b_gate',
    group: '场景一 · 保安在岗与健康',
    title: '值守人员倒地',
    location: '东校区 校门 门卫室值班岗',
    level: 'L3',
    description: '有人倒地不起，系统会自动叫校医和广播',
    icon: <HeartPulse className="size-4" />,
  },
  {
    type: 'smoke',
    buildingId: 'b_dorm_a',
    group: '场景二 · 火灾（校内 / 校园外围）',
    title: '宿舍走廊烟雾',
    location: '宿舍楼 A 栋 4F 走廊',
    level: 'L2',
    description: '走廊有烟，需要确认是不是真着火',
    icon: <CloudFog className="size-4" />,
  },
  {
    type: 'fire',
    buildingId: 'b_canteen',
    group: '场景二 · 火灾（校内 / 校园外围）',
    title: '后厨明火',
    location: '食堂 2F 燃气间',
    level: 'L3',
    description: '厨房着火，系统会自动拉响警报和广播',
    icon: <Flame className="size-4" />,
  },
  {
    type: 'smoke',
    buildingId: 'b_periph',
    group: '场景二 · 火灾（校内 / 校园外围）',
    title: '围墙外垃圾站冒烟',
    location: '东校区 校园外围 东北角垃圾站',
    level: 'L2',
    description: '围墙外垃圾站冒烟，怕烧到学校',
    icon: <Thermometer className="size-4" />,
  },
  {
    type: 'crowd',
    buildingId: 'b_teach_b',
    group: '场景三 · 人员密集与冲突',
    title: '楼梯口人群聚集',
    location: '教学楼 B 栋 1F 楼梯口',
    level: 'L2',
    description: '楼梯口人太多，可能挤到人',
    icon: <Users className="size-4" />,
  },
  {
    type: 'crowd',
    buildingId: 'b_gate_w',
    group: '场景三 · 人员密集与冲突',
    title: '校门轻度聚集',
    location: '西校区校门访客通道',
    level: 'L1',
    description: '校门人稍多，先记下来看看',
    icon: <Radio className="size-4" />,
  },
  {
    type: 'conflict',
    buildingId: 'b_canteen',
    group: '场景三 · 人员密集与冲突',
    title: '食堂疑似冲突',
    location: '东校区 食堂 一层打餐区',
    level: 'L2',
    description: '食堂有人推搡，广播劝开并派人去',
    icon: <Swords className="size-4" />,
  },
  {
    type: 'vehicle_speed',
    buildingId: 'b_gate',
    group: '场景四 · 异常车辆',
    title: '校门口车辆超速',
    location: '东校区 校门 校门外主路',
    level: 'L2',
    description: '有车在校门口开太快，通知门卫提醒减速',
    icon: <Gauge className="size-4" />,
  },
  {
    type: 'vehicle_intrusion',
    buildingId: 'b_gate',
    group: '场景四 · 异常车辆',
    title: '车辆强行闯入',
    location: '东校区 校门 人车混行通道',
    level: 'L3',
    description: '有车硬闯校门，通知门卫拦车',
    icon: <Car className="size-4" />,
  },
];

export const SimulationDialog: React.FC<SimulationDialogProps> = ({
  open,
  onOpenChange,
}) => {
  const { triggerSimulation, triggerGuardReminder } = useAppStore();
  const navigate = useNavigate();
  const [lastId, setLastId] = useState<string | null>(null);

  const handleTrigger = (type: EventType, buildingId: string) => {
    if (
      type === 'guard_sleep' ||
      type === 'guard_phone' ||
      type === 'guard_absent'
    ) {
      const reminder = triggerGuardReminder(type as GuardReminderType, buildingId);
      setLastId(reminder.id);
      onOpenChange(false);
      toast.success('已模拟在岗异常：先提醒本人，不直接上报', {
        description: `${reminder.buildingName} ${reminder.areaName} · 当班 ${reminder.guardName}`,
      });
      navigate(`/attendance?focus=${reminder.id}`);
      return;
    }
    const event = triggerSimulation(type, buildingId);
    setLastId(event.id);
    onOpenChange(false);
    if (event.silencedBy) {
      toast.success('已模拟一条静音中的告警', {
        description: `${event.buildingName} ${event.areaName} · 命中临时静音，只留档、不弹窗、不自动广播`,
      });
    } else {
      toast.success('已经模拟了一条告警', {
        description: `${event.buildingName} ${event.areaName}`,
      });
    }
    navigate(`/alerts?focus=${event.id}`);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[88vh] max-w-3xl overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="font-display text-xl">模拟演示：四类场景都能试</DialogTitle>
          <DialogDescription>
            点下面的情况，系统会假装发生一次，带你走一遍怎么处理。
            {lastId ? (
              <span className="ml-1 text-primary tnum">刚刚模拟的是 {lastId}</span>
            ) : null}
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-4">
          {SCENARIO_GROUPS.map((group) => {
            const scenarios = SCENARIOS.filter((item) => item.group === group);
            return (
              <section key={group}>
                <h3 className="mb-1.5 text-[12px] font-medium text-muted-foreground">
                  {group}
                </h3>
                <div className="grid gap-2 sm:grid-cols-2">
                  {scenarios.map((scenario) => (
                    <button
                      key={`${scenario.type}-${scenario.location}`}
                      type="button"
                      onClick={() => handleTrigger(scenario.type, scenario.buildingId)}
                      className="group flex items-center gap-3 rounded-md border border-border bg-muted/30 p-3 text-left transition-colors hover:border-primary/40 hover:bg-primary/[0.06]"
                    >
                      <span className="flex size-9 shrink-0 items-center justify-center rounded-sm border border-border bg-background text-primary">
                        {scenario.icon}
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="flex items-center gap-2">
                          <span className="text-sm font-medium">{scenario.title}</span>
                          <span
                            className={
                              scenario.level === 'L3'
                                ? 'rounded-sm border border-status-l3/40 bg-status-l3/15 px-1.5 text-[10px] text-status-l3 tnum'
                                : scenario.level === 'L2'
                                  ? 'rounded-sm border border-status-l2/40 bg-status-l2/10 px-1.5 text-[10px] text-status-l2 tnum'
                                  : 'rounded-sm border border-status-l1/40 bg-status-l1/10 px-1.5 text-[10px] text-status-l1 tnum'
                            }
                          >
                            {scenario.level === 'L3'
                              ? '红色'
                              : scenario.level === 'L2'
                                ? '黄色'
                                : '蓝色'}
                          </span>
                        </span>
                        <span className="mt-0.5 block text-[13px] leading-snug text-muted-foreground">
                          {scenario.location}
                          <br />
                          {scenario.description}
                        </span>
                      </span>
                      <ArrowRight className="size-4 shrink-0 text-muted-foreground transition-transform group-hover:translate-x-0.5 group-hover:text-primary" />
                    </button>
                  ))}
                </div>
              </section>
            );
          })}
        </div>
        <div className="flex justify-end">
          <Button variant="ghost" size="sm" onClick={() => onOpenChange(false)}>
            取消
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
};
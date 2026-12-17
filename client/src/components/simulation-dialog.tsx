import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Flame, CloudFog, Users, Radio, ArrowRight, Moon, Car, Swords, Thermometer } from 'lucide-react';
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
import type { EventType } from '@/store/types';

interface SimulationDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

const SCENARIOS: {
  type: EventType;
  buildingId: string;
  title: string;
  location: string;
  level: 'L1' | 'L2' | 'L3';
  description: string;
  icon: React.ReactNode;
}[] = [
  {
    type: 'smoke',
    buildingId: 'b_dorm_a',
    title: '宿舍走廊烟雾',
    location: '宿舍楼 A 栋 4F 走廊',
    level: 'L2',
    description: '视觉烟雾命中 + VLM 复核，需人工确认',
    icon: <CloudFog className="size-4" />,
  },
  {
    type: 'fire',
    buildingId: 'b_canteen',
    title: '后厨明火',
    location: '食堂 2F 燃气间',
    level: 'L3',
    description: '高置信自动触发声光与预置广播',
    icon: <Flame className="size-4" />,
  },
  {
    type: 'crowd',
    buildingId: 'b_teach_b',
    title: '楼梯口人群聚集',
    location: '教学楼 B 栋 1F 楼梯口',
    level: 'L2',
    description: '密度超阈值，提前预警踩踏风险',
    icon: <Users className="size-4" />,
  },
  {
    type: 'crowd',
    buildingId: 'b_gate_w',
    title: '校门轻度聚集',
    location: '西校区校门访客通道',
    level: 'L1',
    description: '低置信仅记录，可观察处理',
    icon: <Radio className="size-4" />,
  },
  {
    type: 'guard_sleep',
    buildingId: 'b_gate',
    title: '门卫室睡岗',
    location: '东校区 校门 门卫室值班岗',
    level: 'L2',
    description: '姿态识别持续无动作，广播点名核实',
    icon: <Moon className="size-4" />,
  },
  {
    type: 'vehicle_intrusion',
    buildingId: 'b_gate',
    title: '车辆强行闯入',
    location: '东校区 校门 人车混行通道',
    level: 'L3',
    description: '道闸声光 + 广播，联动门岗拦截',
    icon: <Car className="size-4" />,
  },
  {
    type: 'conflict',
    buildingId: 'b_canteen',
    title: '食堂疑似冲突',
    location: '东校区 食堂 一层打餐区',
    level: 'L2',
    description: '行为识别推搡，广播劝离并派单',
    icon: <Swords className="size-4" />,
  },
  {
    type: 'smoke',
    buildingId: 'b_periph',
    title: '围墙外垃圾站冒烟',
    location: '东校区 校园外围 东北角垃圾站',
    level: 'L2',
    description: '红外测温 68℃ + 烟雾识别，防火情蔓延',
    icon: <Thermometer className="size-4" />,
  },
];

export const SimulationDialog: React.FC<SimulationDialogProps> = ({
  open,
  onOpenChange,
}) => {
  const { triggerSimulation } = useAppStore();
  const navigate = useNavigate();
  const [lastId, setLastId] = useState<string | null>(null);

  const handleTrigger = (type: EventType, buildingId: string) => {
    const event = triggerSimulation(type, buildingId);
    setLastId(event.id);
    onOpenChange(false);
    toast.success(`已触发模拟告警 ${event.id}`, {
      description: `${event.buildingName} ${event.areaName} · ${event.level}`,
    });
    navigate(`/alerts?focus=${event.id}`);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle className="font-display text-lg">模拟演示</DialogTitle>
          <DialogDescription>
            手动注入一条演示告警，用于走通「识别 → 复核 → 确认 → 广播 → 派单 → 消警」全流程。
            {lastId ? (
              <span className="ml-1 text-primary tnum">最近触发 {lastId}</span>
            ) : null}
          </DialogDescription>
        </DialogHeader>
        <div className="grid gap-2 sm:grid-cols-2">
          {SCENARIOS.map((scenario) => (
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
                    {scenario.level}
                  </span>
                </span>
                <span className="mt-0.5 block truncate text-[11px] text-muted-foreground">
                  {scenario.location} · {scenario.description}
                </span>
              </span>
              <ArrowRight className="size-4 shrink-0 text-muted-foreground transition-transform group-hover:translate-x-0.5 group-hover:text-primary" />
            </button>
          ))}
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

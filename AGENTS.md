# 校园安防智能预警平台

面向 K12 学校与承接校园安保的保安公司，覆盖四类 V1 场景：保安在岗与健康（睡岗 / 玩手机 / 脱岗 / 健康风险）、火灾（校内烟火 + 校园外围火情与红外测温）、人员密集与暴力冲突、异常车辆（超速 / 闯入）。核心链路：状态识别 → 介入报警 → 预防。支持多校区、多角色。

## 运行形态（重要）

- **纯前端可交互原型**：演示数据 + `localStorage` 持久化，**没有后端接口**。不要新增 NestJS 模块、API 路由或数据库表。
- 唯一数据源：`client/src/store/`。所有页面通过 `useAppStore()` 读写，**禁止页面内自建 mock 数组、禁止 fetch / axios**。
- 持久化 key：`campus-safety-state-v1`（`store/labels.ts` 的 `STORAGE_KEY`）；`resetDemo()` 可恢复种子数据。
- 演示账号（密码统一 `123456`）：`patrol` 李卫东（巡检保安）、`manager` 周敏（学校安全负责人，承担值班处置）、`ops` 罗立成（区域安全负责人 / 项目经理）。

## 数据契约（唯一事实源，写页面先读这两个文件）

- `client/src/store/types.ts` — 全部领域类型
- `client/src/store/app-store.tsx` — Context、action 实现
- `client/src/store/demo-data.ts` — 种子数据；`COMPANY_NAME`、`campuses`、`patrolMembers`、`users`
- `client/src/store/labels.ts` — 等级 / 状态 / 类型 / 角色标签与样式映射；`TYPE_PLAIN` 为每个告警类型的大白话说明（列表 / 监控卡 / 模拟弹窗统一使用），等级标签带完整中文（`L2 黄色 · 待确认`），状态用口语（`先记下` / `已处理完`）

`useAppStore()` 暴露：

```ts
state: AppState            // events / tasks / devices / plans / drills / reports / thresholds / activeCampusId / currentUserId
campuses, users, currentUser, activeCampus
visibleEvents              // 已按 activeCampus 过滤的事件（列表页用它）
metrics                    // todayCount / pendingCount / closedCount / onlineDeviceCount / totalDeviceCount / avgFirstActionMinutes / l3Today
patrolMembers
login(username, password) => boolean
logout()
switchUser(userId)
setActiveCampus(campusId)  // 'all' 表示全部校区
confirmEvent(eventId)      // 待确认 → 处置中(dispatched)，写时间线
broadcastEvent(eventId)    // 置 broadcastSent，写时间线
dispatchEvent(eventId, patrolId) // 生成巡检任务 + 置 dispatched
transferToField(eventId)   // 转现场核查：生成高优任务
markFalseAlarm(eventId, reason)
clearEvent(eventId)        // 消警 → cleared，并结束关联任务
generateEventReport(eventId) // 生成事件报告 → closed
acceptTask / arriveTask / completeTask(taskId, note?) / addTaskPhoto / setVoiceNote
triggerSimulation(type?) => SecurityEvent  // 手动注入模拟告警（8 种预设：smoke / fire / crowd / crowd_l1 / guard_sleep / vehicle_intrusion / conflict / smoke_periph）
startDrill(campusId, 'fire' | 'evacuation' | 'defense') => drillId
finishDrill(drillId)
createReport('weekly' | 'monthly' | 'drill') => reportId
updateThresholds(patch)
eventById(eventId)
resetDemo()
```

关键字段：`SecurityEvent` 含 `level(L1|L2|L3)`、`status`、`confidence`、`triggerReason`、`vlm{conclusion,confidence,basis[]}`、`sensors{smoke,temp,tempValue,manual}`、`timeline[]`、`assignedPatrolIds`、`broadcastText`、`broadcastSent`、`falseAlarmReason`、`density`、`createdAt`、`scene`。

`begin` 级约束：`status` 仅 `pending | observing | dispatched | closed | cleared | false_alarm`；`task.status` 仅 `pending | accepted | arrived | done`。

角色路由：`ROLE_HOME_PATH.ops = '/operations'`；学校安全负责人可访问 `/settings`，但仅显示「阈值」「通知」两个页签（用户 / 校区 / DangerZone 仅项目经理可见）；巡检保安走统一 `Layout`（侧栏「我的巡检任务」「个人助手」）。事件详情 / `?focus=` 按角色范围取事件（`lib/role-access.ts` 的 `findScopedEvent`）：保安仅能看派给自己的任务关联事件，其他角色仅限 `visibleEvents`。顶栏「手机演示」模式下外层只渲染 `MobileDemoShell`（手机框 + iframe），store / 升级计时 / 接口轮询只在 iframe 内运行。

## 共享组件（已实现，直接复用，不要重写）

- `@client/src/components/security/badges` — `LevelBadge`、`StatusBadge`、`TypeTag`、`TypeIcon`、`DeviceStatusDot`
- `@client/src/components/security/metric-card` — `MetricCard`（指标卡）
- `@client/src/components/security/page-header` — `PageHeader`、`Panel`、`EmptyState`
- `@client/src/components/security/camera-scene` — `CameraScene`（SVG 监控画面 + AI 识别框，props：`scene`、`code`、`detection{label,tone,confidence}`、`live`、`offline`、`timestamp`、`compact`）
- `@client/src/components/simulation-dialog` — 模拟演示弹窗（已在顶栏挂载）
- 图标只用 `lucide-react`；UI 用 `client/src/components/ui/*`（shadcn）

## 设计规范

### 场景约束

- 产品定位：安保公司监控中心值班员在 7×24 值守台上接警处置，用起来像消防主机面板与监视墙拼成的一张值班台，而不是又一个通用后台。
- 应用类型：业务工具；理由：多人协作、数据长期累积、需要批量处置与高频操作。
- 使用者与场合：监控中心值班员（大屏 / 工位长时间盯屏）、巡检保安（手机 / 电脑同一页面）、校区安全负责人与项目经理（报表阅读）。界面只服务这四类人完成任务；值班员与巡检保安年龄偏大、文化水平不高，界面按适老化简化（见下）。
- 视觉主角：**实时告警列表与处置状态**；监控墙次之。
- 信息密度：中等。值班员与巡检保安界面只留当前最重要的信息和 1 个主操作，次要指标 / 技术细节折叠（`details.fold-panel`）。
- 页面结构：全局侧栏（已实现于 `Layout.tsx`）；选择理由：并列业务模块多、需持续切换与告警入口。
- 工作面板：无。
- 用户风格原话：无。
- 应用身份：不展示平台名称 / Logo；产品自身「校园安防智能预警平台」作为产品标题出现于登录页与侧栏，不重复放在每个页面正文。

### 视觉方向：值班台监视墙

| 项 | 取值 | 用途 |
|---|---|---|
| 背景 | `--background` hsl(218 50% 97%) | 页面底色 |
| 卡片 | `--card` hsl(0 0% 100%) | 面板 / 指标卡 |
| 正文 | `--foreground` hsl(222 47% 11%) | 主要文字 |
| 次要文字 | `--muted-foreground` hsl(215 16% 47%) | 说明 / 表头 |
| 主色 | `--primary` hsl(221 83% 53%) 科技蓝 | 主操作、选中 |
| 强调色 | `--status-l2` 琥珀 hsl(30 95% 44%) | L2、待确认、演示按钮 |
| 边框 | `--border` hsl(214 32% 91%) | 分隔线、输入框 |
| 语义色 | L3 `--status-l3` / L2 `--status-l2` / L1 `--status-l1` / 在线 `--status-online` / 离线 `--status-offline` | 等级与设备状态 |
| 字体 | 标题 `var(--font-serif)`（Barlow Condensed + Noto Sans SC）/ 正文 `var(--font-sans)` / 数字 `var(--font-mono)` | |
| 圆角 | `--radius` 6px（sm 2 / md 4 / lg 6） | 面板、按钮、标签 |
| 阴影 | 仅浮层（popover/dialog） | |
| 图标线宽 | 1.75px | 全应用统一 |
| 字号阶梯 | 10 / 11 / 12 / 13 / 14 / 18 / 24 / 32 | 微型标签 / 辅助 / 表格 / 正文 / 小标题 / 弹窗标题 / 页标题 / 指标数字 |
| 点睛样式 | `.scanlines` 扫描线、`.tech-grid` 网格、`.sweep-line` 扫描动画、`.live-dot` 脉冲 | 仅用于监控画面与登录页背景，不穿过文字 |
| 动效 | 入场 `.rise`；面板 / 弹窗淡入位移动效；悬停改边框与底色 | 遵守 `prefers-reduced-motion` |

### 适老化与低学习成本（值班员 / 巡检保安，覆盖上方部分视觉约定）

- 字号：`index.css` 末尾统一放大旧字号（9→11、10→12、11→13、12→14、13→15px），正文不小于 14px；主操作按钮 `h-11`、`text-[15px]` 以上。
- 文案：用口语和大白话，界面不出现「置信度」「VLM」「设备编号」「楼层」等技术字段；告警类型说明统一用 `TYPE_PLAIN`，状态用 `先记下 / 已处理完 / 已消警 / 误报`。
- 等级：`LevelBadge` 默认完整展示 `L1 蓝色 · 仅记录 / L2 黄色 · 待确认 / L3 红色 · 立即处置`，不再只显示 `L2`；列表同时用颜色 + 文字。
- 处置卡：顺序固定为「一句话状态提示 → 现场画面 → 先做这几步 → 应急广播词 → 派给谁 → 现场任务」，AI 依据 / 传感器 / 关键帧等收进折叠区；不要恢复原 7 区块直铺。
- 巡检任务 `/mobile`：不使用手机外框（`PhoneFrame` 已删除），与其他页面同一 `Layout`：左侧保安信息与任务统计，右侧待处理 / 进行中 / 已完成卡片网格，卡片含现场画面、到现场指引、一键拨打值班室。
- 筛选与监控：告警中心默认只显示搜索 + 状态，其余筛选进入折叠区；监控墙区域用下拉选择，不用 chip 墙。
- 模拟演示：弹窗说明也用大白话，不暴露置信度 / 温度阈值等细节。

### 间距

- 页面区块纵向间距 `gap-4`（16px），页面标题与内容 `space-y-5`。
- 面板内边距 `p-4`；表头 / 面板头 `px-4 py-3`；并列卡片间距 `gap-3`；表格行 `px-4 py-3`。
- 内容区左右留白由 `Layout` 统一提供（`px-3 sm:px-4 lg:px-6`），页面内不再叠加横向 padding。

### 页面实现约束

- 颜色只用主题 token（`bg-card`、`text-primary`、`border-border`、`text-status-l3` 等），禁止写死色值；图表用 hex。
- 数字、时间、编号加 `.tnum`；页面标题用 `.font-display`；状态色只在等级 / 状态标签与关键数字上出现。
- 悬停：卡片与按钮至少变两样（边框 + 底色，或底色 + 轻微位移）；列表行 / 表格行只加深底色，不上浮。
- 每块异步 / 空数据都要有空态（用 `EmptyState`）与明确下一步入口。
- 禁止 Card 套 Card；禁止原生 `input/select/textarea`；禁止 `alert/confirm`；禁止 `console`；禁止 emoji。
- 交互反馈用 `toast`（`sonner`，已挂载）表示提交结果，字段级错误就地展示。
- 图表：`ReactECharts theme="ud"`，高度 ≥300px，色板 `#2fd3a0 #3fb8f5 #f5b441 #ff5a4e #b98cff`，`legend bottom:0`、`grid containLabel`、饼图关闭 label。

## 智能问答（/assistant）

- 当前为演示模式：`pages/assistant/use-assistant-chat.ts` 基于本地事件数据与预案知识库拼出「结论 → 依据 → 处置步骤 → 引用」回答，不调用外部大模型，回答中明示「未连接外部大模型」。
- 若接入真实模型，只能经 `client/src/store/api-bridge.ts` 且仅当 `VITE_API_BASE` 已配置；回答必须展示引用来源（事件数据 / 预案条目）。

## 页面路由

全部页面已实现。处置动线：告警中心列表 → 一屏处置卡（`?focus=<id>`）→ 确认/误报/派单/消警 → 事件详情时间线 → 生成报告闭环；移动端任务状态与 PC 端共享同一 store。

| 路由 | 页面 | 要点 |
|---|---|---|
| `/login` | 登录 | 已完成 |
| `/` | 工作台 | 已完成 |
| `/monitor` | 实时监控 | 已完成 |
| `/alerts` | 告警中心 | 已完成 |
| `/alerts/:eventId` | 事件详情 | 已完成 |
| `/prevention` | 预防中心 | 已完成 |
| `/devices` | 设备管理 | 已完成 |
| `/assistant` | 智能问答（侧栏名；演示模式基于本地事件与预案生成回答） | 已完成 |
| `/operations` | 多校区运营 | 已完成 |
| `/settings` | 系统管理 | 已完成 |
| `/mobile` | 我的巡检任务（统一页面布局；手机演示模式下为移动版任务页） | 已完成 |
| `/agent` | 个人助手（今天 / 待办或告警 / 校区 / 报告 / 我的；写操作先出确认卡，执行前复核数据） | 已完成 |
| `/attendance` | 在岗管理（睡岗 / 玩手机 / 脱岗提醒与异议，按姓名 + 校区匹配保安） | 已完成 |
| `/map` | 校园地图 | 已完成 |

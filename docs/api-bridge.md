# 识别服务接入说明（给识别服务开发者）

平台是纯前端网页，不能接收推送。**识别服务做服务端，平台每 3 秒来拉一次事件，处置后把结果回传给你。**

## 1. 怎么联调

```bash
# 识别服务（或模拟器）监听 8000 端口，必须允许跨域（CORS: *）
python3 tools/mock_ai_server.py

# 平台指向识别服务，本地启动
VITE_API_BASE=http://127.0.0.1:8000 npm run dev
# 打开 http://localhost:5173 ，顶栏显示「识别服务：已连接」即接通
```

- 不配置 `VITE_API_BASE` 时平台是纯演示模式，不发任何请求。
- GitHub Pages 线上版连不到你本机的 `127.0.0.1`，联调请用本地 `npm run dev`。

## 2. 你要提供的两个接口

### GET `/api/security/events?since=<ISO时间>`

返回 `createdAt` 晚于 `since` 的事件；首次请求不带 `since`。返回数组，或 `{ "events": [...] }`。

```json
[{
  "id": "AI-20261217-001",
  "type": "guard_phone",
  "level": "L1",
  "confidence": 0.88,
  "triggerReason": "值班保安持续低头使用手机超过 60 秒",
  "campusId": "c_east",
  "buildingName": "安保中心",
  "areaName": "监控中心值班位",
  "floor": "1F",
  "cameraId": "CAM-07",
  "createdAt": "2026-12-17T06:20:00.000Z",
  "evidence": { "snapshotUrl": "/evidence/AI-20261217-001.jpg", "clipUrl": "/evidence/AI-20261217-001.mp4" }
}]
```

| 字段 | 必填 | 说明 |
|---|---|---|
| `id` | 是 | 全局唯一；同一 id 再次返回只更新识别字段（置信度、原因、截图），不会重复建事件 |
| `type` | 否 | 见第 4 节；不认识的类型归为「设备异常」，原因前加 `[原类型]` |
| `level` | 否 | `L1`/`L2`/`L3`，缺省 `L2` |
| `confidence` | 否 | 0–1，也接受 0–100 |
| `createdAt` | 否 | ISO 时间，缺省为平台收到的时间；建议必填，`since` 依赖它 |
| `campusId` | 否 | `c_east` / `c_west`，未知时归到 `c_east` |
| `evidence.snapshotUrl` / `clipUrl` | 否 | 绝对地址或以 `/` 开头的相对地址（自动拼接识别服务根地址）；有截图时处置卡显示真实画面 |
| `status` | — | **平台忽略**。事件状态由平台决定：`L1` 进入观察中，其余进入待确认 |

### POST `/api/security/events/{id}/actions`

值班员处置后平台回传，返回任意 2xx 即可。只回传来自识别服务的事件。

```json
{ "action": "confirm", "operatorId": "safe-admin", "operatorName": "陈守明", "note": "可选备注" }
```

`action` 取值：`confirm` 确认、`false_alarm` 误报（`note`=误报原因，可作训练负样本）、`dispatch` 派单 / 转现场、`broadcast` 广播、`clear` 消警或现场处置完成。

回传失败平台只弹提示，本地处置照常生效，不会重试。

## 3. 断线表现

接口不可达时顶栏显示「识别服务：断开」，已收到的事件保留，恢复后自动继续拉取。

## 4. 支持的事件类型

| type | 显示 | type | 显示 |
|---|---|---|---|
| `fire` | 明火 | `guard_phone` | 保安玩手机 |
| `smoke` | 烟雾 | `guard_sleep` | 保安睡岗 |
| `crowd` | 人群密度 | `guard_absent` | 保安脱岗 |
| `fall` | 跌倒 | `health_risk` | 健康风险 |
| `intrusion` | 违规闯入 | `vehicle_intrusion` | 车辆闯入 |
| `device` | 设备异常 | `vehicle_speed` | 车辆超速 |
| | | `conflict` | 疑似冲突 |

## 5. 模拟器

`tools/mock_ai_server.py` 只用 Python 标准库：启动时生成 2 条事件，之后每 20 秒一条（`MOCK_INTERVAL` 可改），终端打印平台回传的动作。手动注入：

```bash
curl -X POST http://127.0.0.1:8000/api/security/events \
  -H 'Content-Type: application/json' \
  -d '{"type":"fire","level":"L3","triggerReason":"明火","areaName":"实验室"}'
```

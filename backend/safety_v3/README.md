# 校园安防后端 · 演示增强版

## 校门时段对照（人群分级）

双击 review.cmd，或启动后分别 POST /api/security/examples/dense、offpeak、blocked（后两项替换路径末尾的 dense）。三者使用同一张图和独立模拟摄像头，避免去重干扰。放学 16:30 为 L1，常规 11:00 为 L2，放学叠加现场堵塞信号为 L3。演示时刻写入 current.crowdContext.localTime，createdAt 仍为事件入库时间。查看 review/results.json。单图不能判断通行顺畅程度，也不直接认定踩踏。

在 cameras.json 给每个摄像头设置 limit、peaks、可选 hardLimit。校门样例按北京时间周一至周五 07:15–08:30 和 16:00–17:30 使用 60 人，其他时刻 10 人。起始包含、结束不含。schoolDays 用 0 至 6 表示周一至周日。calendar 中按日期设置例外，例如 {"2026-12-19":true,"2026-12-21":false} 表示补课和停课。没有设置 peaks 的区域不自动放宽。参数是演示假设，需结合排班、实际视野、历史客流和现场通道容量校准。hardLimit 仅在校方设置后启用。

/frames 请求应持续使用同一个 cameraId，按服务端接收时间判断，实时模式不接受 demoAt。不要用 threshold 覆盖分时阈值，除非确需手动指定。flow 可传 unknown、moving、slow、blocked，来自现场或设备。blocked 表示确认堵塞，直接 L3。危险挤压仍通过 /signals 的 crush 独立处理。L3 分流不会自行拨号。

- 高峰人数达到平时线但未达高峰线先 L1。达到时段线、人数达到其八成且 3–10 秒内净增至少 max(4,时段线×40%)、或人多且移动少时 L2。
- 同摄像头每隔至少 0.5 秒采样，断流超过 5 秒重置。至少三次不同画面，检测框与早期、近期画面均有至少 75% 高重合时提示疑似滞留。持续超线 10 秒且当前达到 1.5 倍时段线并疑似滞留才按持续拥堵升 L3。重复图不累计。该方法只能估算位置变化，尚未跟踪每个人的出入方向。
- current.crowdContext 是本帧判断。已有较高级事件不会因下一帧减少而自动关闭。演示包含合成时段、模拟信号，动态规则通过构造序列测试，未用真实上下学视频验证。
- 密集人群（同一画面人员框达到 10 个）改用两次全图分辨率交叉复核，人员框置信度下限从 0.45 降到 0.25，标注改为圆点，避免框线遮挡。

## 历史客流基线与短时预测

每个摄像头按「星期 + 15 分钟时段」累计历史人数，算出该点位自身的 P50/P90 基线，判断"这个点的这个时间，平时是多少人"。数据存在 runs/flow.db，保留 30 天，同一张图一天只记一次。当前人数超过同时段 P90 的 1.3 倍且至少多出 4 人时升 L2，reason 会写明基线性值——这样同样是 50 人，在平时 5 人的点位会报，在放学 60 人的点位不报。

预测用最近 12 秒的采样做最小二乘斜率外推，若按当前增速会在 180 秒内触及提醒线，提前给 L2 并提示"预计 N 秒后达到提醒线"。它只在连续不同画面下生效，静态样图（same digest）不累计也不触发。

冷启动保护：某个分组样本不足 12 条时不做基线判断，完全回落到时段阈值规则，避免刚上线就把正常客流当异常。基线是逐点位学习的，导入多月数据后才会形成稳定规律。

演示前先跑一次 python seed_history.py，生成最近 42 天的模拟客流写入 runs/flow.db（可加 --days、--camera 调整）。生成后三条样例的差别才能看出来：16:30 放学 50 人（历史 P90 55）判 L1，人多但符合规律；11:00 上课期间 50 人（历史 P90 12）判 L2，reason 明确写「明显高于该点位历史同时段 P90 12 人」；16:30 叠加堵塞信号判 L3。review.cmd 默认使用临时库，想复用基线数据时先设置环境变量 SAFETY_FLOW_DB 指向 runs/flow.db。真实部署不要运行 seed_history.py，否则基线会被模拟数据污染，删掉 runs/flow.db 即可重置。基线偏差、冷启动、斜率外推、到达线时间分别有独立测试，见 check.py 的 BaselineTests。

解压后进入 safety_v3，双击 review.cmd 可离线跑五张图、测速视频和模拟事件。演示时打开 review 里的标注图和 results.json。双击 start.cmd 提供本机接口。无需改动原前端。随包五个权重全部为公开预训练模型，直接推理，未在本项目内重新训练：烟火 fire-smoke-yolov8m，人员与车辆官方 COCO yolo11s，姿态 yolo11n-pose，倒地 fallen/sitting/standing 三分类 yolov8，打架 fight-detection-yolov8。

## 紧急判断

POST /api/security/signals 传 cameraId、kind、injured、trapped、activeThreat、demo。附加标志默认为 false，由现场或可信设备填写。activeThreat 表示正在发生的人身威胁，trapped 表示需要消防救援，injured 表示需要急救。演示务必用 demo=true 或直接调用以下 examples 路径。示例均为 POST。

|路径后缀|场景|建议|
|---|---|---|
|/examples/fire|烟火图像|119|
|/examples/crowd|楼梯口小火苗及人群|L2 立即核查，现场发现火情直接报火警|
|/examples/violence|模拟暴力威胁|110|
|/examples/guard|模拟手环紧急报警|120|
|/examples/injured_fire|模拟火灾有人受伤|119、120|
|/examples/crush|模拟人群挤压险情|110、120|
|/examples/rescue|模拟冲撞、受困并受伤|110、119、120|

emergencyDecision 为 LOG、VERIFY、INTERNAL_URGENT、CALL_NOW 或 SIMULATION。CALL_NOW 时 directReportRequired 和 bypassInternalApproval 均为 true，提示立即人工拨打 emergencyNumbers，同时通知校内人员。callBrief 提供现场摘要，deliveryStatus 为 NOT_SENT，系统未接入接警平台，未真实发送。演示只读取 previewDecision 和 previewNumbers。确认火情通过 signals 上报 kind=fire，无须等待连续画面。暴力、受困、受伤由信号输入，未通过图片自动识别。号码用途参考中国政府网 https://www.gov.cn/ztzl/yjzn/content_562406.htm 。

## 小样本复测

四张原图人工人数依次为垃圾桶 0、楼梯口 6、校门口 4、道路 6（含铁门后遮挡者）。原图再各生成 JPEG 质量 45、亮度 65%、长宽减半三种变体。evaluate.py 可复跑，review/baseline.json 和 benchmark.json 分别为前后结果。所有变体来自同四张图，参与调参，不作为独立验证集。按画面计算，未测框级 mAP、车种准确率或连续视频误报率。

|指标|改进前|改进后|
|---|---|---|
|人数完全相符|13/16|14/16|
|有烟检出（含弱线索）|4/8|8/8|
|明火存在与否|16/16|16/16|
|车辆存在与否|16/16|16/16|

上表为使用随包烟火权重（fire-smoke-yolov8m）运行 evaluate.py 的结果，可用 review.cmd 复跑核对。调暗楼梯图的烟雾已能检出，误报为 0；人数漏检仍是车辆图在 JPEG 压缩和调暗后各少 1 人。仍漏掉压缩和调暗道路图的遮挡人员。弱烟雾需在火苗上方并与火苗区域相交，仅用于提示，不独立升级。车辆数量受远处遮挡影响。人物绿色、车蓝色、火红色、烟橙色。若重新运行 review.cmd，截图更新，JSON 临时库链接请对应查看同名 JPG。

# 校园安防后端 V3 · 本机联调版

已按上传源码核对接口，包含原双线测速模块、权重、样图和本次实测结果。解压后直接打开 safety_v3，双击 start.cmd。默认使用解压目录中的模型。旧服务与前端不受影响。仅在本机使用，未实现多校权限、联网通知或接警平台接入。

## Windows 运行

1. 保持解压目录结构，safety_v3 与 models、examples 同级。也可设置 PC_DEMO_ASSETS 指向 campus_safety_demo 的绝对路径。
2. 双击 review.cmd，用本地 models/best.pt 和 models/yolo11s.pt 跑 examples/campus 下的 fire、crowd、entrance、vehicle 四张 PNG。检查 review 中的标注图和 results.json，逐个核实漏框、重复框、车型和误检。框坐标为归一化左上右下。置信度不代表准确率。若运行失败请先检查报错，该目录可能保留上次的图片。
3. 双击 start.cmd，打开 http://127.0.0.1:8003/docs 试接口。脚本优先使用原 D 盘环境，缺依赖时在该目录执行下方命令。建议 Python 3.12。只加载可信来源的本地权重。默认 CPU，支持环境变量 YOLO_DEVICE。
4. check.cmd 跑规则测试，使用临时数据库和模拟框。联调时队友可把 VITE_API_BASE 指向 http://127.0.0.1:8003 。原前端可能忽略新增字段，triggerReason 也包含主要提示。服务无需前端构建。

```powershell
& 'D:\campus_safety_demo_env\venv\Scripts\python.exe' -m pip install -r requirements.txt
curl.exe -X POST "http://127.0.0.1:8003/api/security/frames?mode=auto&cameraId=gate1&demo=true" -H "Content-Type: image/jpeg" --data-binary "@..\examples\campus\fire.png"
```

## 接入约定

所有业务路径前缀为 /api/security 。本机单进程运行，重启后连续判断窗口重置。runs/security.db 包含事件、照片和处置反馈，按需清理，勿随代码分享。

|方法与路径|用途|
|---|---|
|POST /frames|JPEG 或 PNG 原始字节，默认 auto，同时运行两套模型。可选 fire、crowd、vehicle。查询参数 cameraId、threshold、demo、smokeAlarm、heatAlarm。传感器标志仅传同一地点同时刻的报警。|
|POST /examples/{name}|fire、crowd、entrance、vehicle、guard、speed。车辆样图默认正常道路，可能只返回检测结果。speed 复用随包提供的 speed_demo.py 与 examples/speed.mp4，假设 4 米仅供演示。|
|POST /passage|同一 trackId 通过两条线的 seconds 和 cameraId。依赖外部跟踪器传入时间差，需配置实测距离和限速。|
|POST /signals|人工或外部设备提供 cameraId、kind、injured、demo。支持 fire、violence、conflict、collision、crush、fall、sos 和 guard_absent、guard_sleep、guard_phone。|
|POST /behaviors|JPEG/PNG 原始字节，图像侧连续行为识别：人员倒地、疑似冲突、车辆越界、逆行。内部用姿态模型 + IoU 跟踪 + 时序去抖，触发后走 publish 记录。详见 LIMITS.md。|
|POST /vitals|guardId、heartRate、spo2、alarm、demo。依赖手环紧急报警标志，数值只记录。|
|GET /events|按 createdAt 升序，since 传含时区的 ISO 时间。首次返回全部。|
|POST /events/{id}/actions|action、operatorId、operatorName、可选 note。支持 confirm、dispatch、broadcast、false_alarm、clear。仅记账。|
|GET /status|最近监控、手环、处置和权重文件存在状态。|

## 与前端平台对接

前端来自队友仓库 campus-security-prototype（React 18 + Vite + TS），已按它预留的识别服务桥 client/src/store/api-bridge.ts 对齐，无需改动前端业务代码。构建产物在 campus_backend/client_dist，双击 start_all.cmd 同时拉起识别服务 8003 与静态托管 8080，浏览器打开 http://127.0.0.1:8080 。

| 契约 | 本服务实现 | 说明 |
|---|---|---|
| GET /api/security/events?since= | 已有 | 返回数组，按 createdAt 升序；首屏不带 since 取全量 |
| POST /api/security/events/{id}/actions | 已有 | confirm、false_alarm、dispatch、broadcast、clear 全部落库到 actions 表 |
| 快照 | GET /evidence/{id}.jpg | 事件 evidence.snapshotUrl 为相对路径，前端按 VITE_API_BASE 自动拼接 |

字段对应：type 使用前端的 13 类枚举（fire、smoke、crowd、fall、conflict、vehicle_speed、vehicle_intrusion、guard_sleep、guard_phone、guard_absent、health_risk、device、intrusion），level 为 L1/L2/L3，L1 前端记为观察中、其余为待处置，confidence 取触发类别的最高分，crowd 事件额外带 density 人数。CORS 放行 5173 与 8080。

实测（浏览器）：manager/123456 登录后工作台实时告警出现 4 条 AI- 前缀事件（明火 L3、人群密度 L2、疑似冲突 L3），详情页正常加载后端快照，标记误报后动作回传并在 /status 的 action 字段可见。前端原有的 12 种本地模拟场景与 localStorage 演示数据仍保留，与后端事件并存；前端「模拟演示」按钮不调用后端，真实识别走 /frames 或 /behaviors。

人群能力在界面上有两处：工作台「客流基线与拥堵预测」卡片显示最近一次人群识别的当前人数、时段阈值与历史 P90；事件详情页侧栏「人群基线与预测」面板显示 P50/P90、统计口径（按星期分组或按时段合并）、样本数与越线预测。基线样本不足 12 条时两处都显示「历史样本积累中」，判定回落固定时段阈值。前端改动只涉及四个文件：api-bridge.ts 解析 crowdContext、types.ts 增加类型、side-panels.tsx 增加详情面板、home/crowd-baseline-panel.tsx 为首页卡片。

## 现场配置与判断边界

编辑 cameras.json，按摄像头或设备 ID 配置，重启生效。下例的矩形、人数与距离均为示意值。未登记设备按旧演示约定回落 c_east，位置待核实，上线前须登记。实际测速先标定再设 calibrated 为 true。普通道路 restricted 设为 false。

```json
{"gate1":{"campusId":"c_east","scene":"gate","areaName":"东门禁行通道","buildingName":"东门","limit":12,"roi":[0.1,0.2,0.7,0.95],"restricted":true,"distanceM":6,"limitKmh":15,"calibrated":false}}
```

- 人车按框底边中心落入 roi 计数，烟火看全图。人员最低分 0.45，车辆与烟火 0.35。车辆跨车型高重叠去重。禁区出现车辆 L2，冲撞需额外信号。
- 15 秒内按不同画面统计。人数超过阈值的 80% 且比至少 2 秒前增加则 L1，达阈值 L2，连续三帧达阈值且当前达 1.5 倍则 L3 分流。未配置默认 4 人仅用于演示。没有标定面积不计算人每平方米。
- 烟火疑点 L2。明火分数至少 0.75、最近三帧中两帧明火至少 0.5 且当前也达到、明火至少 0.45 并伴烟雾至少 0.4 或传感器报警、双传感器同时报警，任一满足即 L3 提示 119。规则为试运行参数，需要现场标注验证。
- 在岗疑点先提醒本人，持续上报满 10、20 分钟分别通知学校、区域负责人，间隔大于 90 秒重计。倒地和紧急手环直接提示 120。暴力或冲撞提示 110，有伤员追加 120。暴力、受伤、受困仍需接 signals 或 vitals；倒地与疑似冲突现新增图像侧识别（见下）。
- frames 顶层保留最高级事件，events 含此次全部命中，查看 errors 识别部分失败。无模型或损坏输入返回错误。相同设备、类型和演示状态 60 秒内去重，升级另发新 ID 并附 supersedes。历史记录仍可检索。reportTo 是建议接收角色，emergencyNumbers 是人工拨打提示，demo=true 只给 previewNumbers。无自动拨号或消息发送。

## 连续行为识别（新增）

新增 events.py、tracking.py、fall.py、fight.py、behavior.py、detectors.py 与 /behaviors 接口。四项能力为「规则 + 公开预训练检测权重」双路并联，任一路命中即作为证据，权重缺失时自动退回纯规则：

- 时序聚合：滑窗投票 + 状态机 + 冷却，把逐帧信号去抖为事件。
- 车辆越界：IoU 跟踪 + ROI 越界/停留/逆行（cameras.json 可配 allowedDir）。
- 人员倒地：yolo11n-pose 关键点（躯干夹角为主、宽高比/头髋落差为辅）与 models/fall_best.pt 的 fallen 框并联，隔帧推理适配 CPU。
- 疑似冲突：多人近距离接触规则与 models/fight_best.pt 的打架框并联，结论标注「需人工核验」。

参数集中在 config.yaml（inference.fall_model / fall_box_conf / fight_model / fight_box_conf），逻辑自测用 selftest.py（12 组）。真实视频精度与阈值边界见 LIMITS.md。倒地检测权重在 standing 类别的 0.5 置信度以下会误报，故 fall_box_conf 默认取 0.60，该阈值以下不参与判定。三条站立人群样例连续 6 帧实测无倒地与冲突误报，未在真实倒地/打架视频上标定。依赖 models/yolo11n-pose.pt、models/fall_best.pt、models/fight_best.pt。

## 处置可达性（保安手环定位）

事件详情页的「处置可达性」面板给出最近在岗保安、距离与到场预估，判断能否在该等级时限内赶到；赶不到立即升级，不等超时。

- 位置来源：`guards.json` 内的校园平面米制坐标（x, y, 楼层），手环通过 `POST /api/security/guards/position` 上报，接真实 UWB / 蓝牙信标时只替换上报源
- 计算：直线距离 × 绕行系数 ÷ 步行速度 + 跨楼层耗时，参数在 `config.yaml` 的 `respond` 段
- 时限：L3 到场 120 秒、L2 300 秒、L1 不要求；确认时限 L3 30 秒、L2 90 秒
- 升级判定：`GET /api/security/dispatch?eventId=` 实时返回 `escalate` 与 `reportTo`（校方值班领导、区域安全负责人），前端面板每 10 秒刷新
- 演示：`POST /api/security/examples/periph` 触发东北角垃圾站火情，最近保安 257 米、预计 240 秒，超过 L3 到场时限 → 面板显示「保安无法按时到场，已升级」；`examples/fire` 为实验楼，33 米 28 秒可达，不升级

三段响应时间已按等级重定：识别上报单帧约 0.3-0.8 秒（CPU）；连续确认时长在 `config.yaml` 的 `events` 段（倒地 1.2 秒、冲突 1.6 秒、车辆越界 0.8 秒）；人工确认时限见 `respond.ack_timeout`。连续确认不建议继续压缩，它是抑制误报的关键。

## 联动号码（110 / 119 / 120）

`policy.route` 按事件类型与现场报告的组合条件给出号码，事件详情页「联动号码」面板展示；同一事件涉及多种险情时号码合并上报，不拆成多张工单。

| 事件 | 号码 | 条件 |
|---|---|---|
| 明火 / 烟雾（视觉） | 119 | 明火置信度 ≥0.75、连续多帧命中，或烟感与温感双重确认 |
| 现场报告火情 | 119，有人受伤加 120 | 人工上报 |
| 暴力威胁 | 110，有人受伤加 120 | 现场报告 |
| 疑似冲突 / 人群密集 | 不报警，先核查 | 规则级判定，未达对外报警条件 |
| 人群挤压 / 踩踏险情 | 110 + 120 | 现场报告 |
| 人员倒地 | 120 | 现场报告 |
| 手环紧急报警 | 110 + 120 | 人工触发，可能同时涉及人身安全与医疗 |
| 车辆冲撞 | 110，有人受困加 119，有人受伤加 120 | 现场报告 |
| 车辆闯入 / 超速 | 110 | 冲撞岗亭或现场无法拦截 |
| 睡岗 / 玩手机 / 脱岗 | 不对外报警 | 内部管理事项 |

演示环境返回的联系人带 `simulated=true`，只展示号码不自动拨号；真实部署时 `directReportRequired` 与 `bypassInternalApproval` 置为 true。前端原有的「应急联络倒计时」按事件类型给出单个主拨号码并演示 60 秒自动预拨，与本面板并存：倒计时负责单号码处置流程，本面板负责完整的联动号码清单。

## 自动派单

事件成立后不再人工挑选保安：系统按到场时间排序，直接通知最近的在岗保安，处置面板显示「已通知」+ 距离 + 预计到场秒数；其余保安收进备选折叠区。

若全部在岗保安预计到场都超过该等级时限，判定为 `allTooFar`，立即升级至校方值班领导，并在面板上给出「准备拨打」的号码（取自事件的 `contacts`）。派单结果按事件记忆，同一事件只派一次。

演示数据中 `guards.json` 的保安（李卫东、王建平、孙立、赵海峰）与前端巡检名单按姓名对齐，两处显示同一个人；坐标分别为实验楼、教学楼 B 栋、食堂与校门、西校区。


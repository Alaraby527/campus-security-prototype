# 校园安防智能预警平台（交互原型）

面向 K12 学校与承接校园安保服务的保安公司的安防原型，覆盖 **火灾（烟雾 / 明火）** 与 **踩踏（人群密度 / 异常聚集 / 跌倒）** 两类场景，核心链路：

**状态识别 → 介入报警 → 预防**

## 文档与链接

- **在线预览**：https://alaraby527.github.io/campus-security-prototype/
- 产品 PRD：[docs/PRD.md](docs/PRD.md)（同步自飞书文档《校园与园区智能安防系统 PRD（V1.0）》，飞书修订版本 59）
- 在线 PRD：https://ocnoxlehf0e4.feishu.cn/docx/QvXHdjhvLo0o8vxEybQc9XQXnme
- 妙搭原型：https://ocnoxlehf0e4.doubaoapps.com/app/app_17m4mz23qzu

> 修改代码并 push 到 `main` 后，GitHub Actions 会自动重新构建并更新在线预览（约 1 分钟）。队友协作可在仓库 Settings → Collaborators 中添加，或 fork 后提 PR。

## 原型范围

- 纯前端可交互原型：演示数据 + `localStorage` 持久化，无后端业务接口。
- 11 个页面：登录、工作台、实时监控（IOC）、告警中心、事件详情、预防中心、设备管理、系统管理、智能助手、多校区运营、巡检移动端。
- 告警分级：`L1` 仅记录观察、`L2` VLM 复核 + 人工确认、`L3` 自动触发本地声光与预置广播，并支持一键消警。
- 演示数据：明德实验学校（东校区 / 西校区）、安盾保安服务有限公司。
- 预防中心：风险热力图、重点时段、巡检任务（含手机端预览）、演练发起 / 结束、预案库、周报 / 月报 / 演练复盘。

## 演示账号

密码统一为 `123456`：

| 账号 | 姓名 | 角色 |
| --- | --- | --- |
| `safe-admin` | 陈守明 | 值班员 |
| `patrol` | 李卫东 | 巡检保安 |
| `manager` | 周敏 | 安全负责人 |
| `ops` | 罗立成 | 项目经理 |

## 本地运行

环境要求：Node.js ≥ 22.18.0、npm ≥ 10。

```bash
npm install
npm run dev
```

常用脚本：

| 命令 | 作用 |
| --- | --- |
| `npm run dev:client` | 只启动前端（Vite） |
| `npm run dev:server` | 只启动后端（NestJS watch，原型无业务接口） |
| `npm run type:check` | 前后端类型检查 |
| `npm run lint` | 代码检查（含 oxlint） |
| `npm run build:prod` | 生产构建 |

> 说明：依赖中的 `@lark-apaas/*` 为平台私有包，脱离妙搭平台安装和启动可能受限；智能助手页面依赖平台插件实例，在平台外没有对应凭证时无法调用，其余页面与交互不受影响。

## 目录结构

```
client/
  src/
    pages/            # 11 个页面
    components/
      security/       # 安防领域共享组件（告警徽章、摄像头画面等）
      business-ui/    # 平台预置业务组件
      ui/             # shadcn 基础组件
    store/            # 唯一数据源（types / demo-data / app-store / labels）
server/               # 模板骨架与智能助手插件声明（无业务接口）
shared/               # 共享类型
scripts/              # 开发、构建、检查脚本
```

## 数据与边界说明

- 业务状态由 `client/src/store/` 统一管理，`localStorage` key 为 `campus-safety-state-v1`，「系统管理 → 重置演示数据」可恢复种子数据。
- 本仓库为产品原型，不构成生产交付；不替代法定消防系统，也不自动拨打 119 / 120。
- 语音上报为「模拟录音 + 文字转写」的原型形态。
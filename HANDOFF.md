# DailyFit 项目交接与进度记录（HANDOFF）

> 本文件用于在每个阶段完成后自动记录项目状态，方便随时回顾进度或在新对话中快速接续开发。

## 当前状态概览
- **最近更新时间**：2026-12-12
- **当前阶段**：第六阶段第 2 步（ChatPage 真实 Gemini 文字聊天与图片压缩识别）已完成

---

## 已完成阶段

### 阶段 1~2：基础样式与项目规范
- 配置 Tailwind CSS v4 + `lucide-react` 深色科技风样式（`#090B0E` / `#14181F` / `#34D399` / `#3B82F6`）。
- 写入项目协作规则 `.agents/rules/workflow.md`、初始 `HANDOFF.md` 与 `.gitignore` 安全忽略项。

### 第四阶段：本地数据库与核心首页/趋势骨架
- 集成 Dexie 本地数据库，完成首页饮水/任务/体重摘要与趋势页体重折线图。

### 第五阶段：5 大页面导航、营养管理、每周统计、运动/状态、天气指导与个人设置
- 完成 5 大响应式导航、`NutritionPage`（饮食与常用食物收藏）、`DashboardPage` 实时营养汇总、`ProgressPage`（每周营养/饮水柱状图、运动与身体状态、Open-Meteo 实时天气与运动指导打卡）及 `ProfilePage`（个人目标估算、JSON 备份恢复与清空）。

### 第六阶段第 1 步：Gemini API 安全代理与个人 Key 配置
- 搭建 Vercel Serverless 代理 `api/gemini.ts`（严格 `'x-goog-api-key'` 请求头鉴权，兼容 `AQ.` 与 `AIza` 密钥）与 `vite.config.ts` 本地代理中间件（自动识别环境变量与 Windows 系统代理并通过 `undici` `ProxyAgent` 转发）。
- 创建 `src/utils/geminiClient.ts` 并在 `ProfilePage.tsx` 实现 Gemini AI 配置与连接测试。

### 第六阶段第 2 步：ChatPage 真实 Gemini 图文对话与持久化
- 新建前端图片压缩工具 `src/utils/imageCompress.ts`：通过 Canvas 将上传/拍摄图片等比缩放到最长边 ≤ 1024px，输出 JPEG（0.8 质量）预览 `dataUrl` 与纯 `base64`。
- 升级 `DailyFitDB` 至 `version(4)`，新增 `chatMessages` 表（持久化近期对话，支持“清空对话”）。
- 新建 `src/utils/nutritionPrompt.ts`：构建 Friendly-Professional 风格 AI 营养师人设（含食物图估算/追问规范、运动截图识别规范与医疗/节食安全红线），并自动注入 `userProfile`、今日 `foodLogs` 汇总与今日 `waterLogs` 总量，限制仅携带最近 12 条历史对话。
- 完整实现 `src/pages/ChatPage.tsx`：未配置 Key 引导跳转、快捷提问按钮、拍照/选图压缩缩略图预览（可取消，点击发送才调用 AI）、加载动画、气泡排版与友好报错提示。
- 已通过 `npm run build` 构建检查与浏览器实测（成功收到真实 Gemini 回复，精准结合用户今日数据，刷新后对话完整保留，零控制台报错）。

---

## 新增或修改的核心文件
- `src/utils/imageCompress.ts`：**新增**，前端 Canvas 图片等比缩放与 JPEG base64 压缩工具。
- `src/types/dailyfit.ts`：**修改**，新增 `ChatRole` 与 `ChatMessage` 类型。
- `src/db/dailyfitDb.ts`：**修改**，升级 `DailyFitDB` 至 `version(4)`，新增 `chatMessages` 表及 `addChatMessage` / `clearChatMessages`。
- `src/utils/nutritionPrompt.ts`：**新增**，AI 营养师 `systemInstruction` 与最近 12 条历史 `contents` 构建器。
- `src/pages/ChatPage.tsx`：**重写**，实现真实 Gemini 文字聊天与图片上传压缩识别界面。
- `src/App.tsx`：**修改**，向 `ChatPage` 传入 `onNavigateToProfile` 跳转回调。
- `HANDOFF.md`：**更新**，记录第六阶段第 2 步完成情况。

---

## 数据结构变化（DailyFitDB v4）
- 数据库从 `version(3)` 升级至 `version(4)`，原有 9 张表结构与索引保持不变。
- 新增第 10 张表 `chatMessages`（索引：`++id, createdAt`）：`id, role('user'|'assistant'), text, imageDataUrl?, createdAt`。

---

## 下一步待办
- 等待用户指定下一个具体小步骤（例如：第七阶段——AI 识别食物/运动后的结构化确认保存卡片，以及 `aiMemories` 长期记忆读写与管理）。

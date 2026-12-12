# DailyFit 项目交接与进度记录（HANDOFF）

> 本文件用于在每个阶段完成后自动记录项目状态，方便随时回顾进度或在新对话中快速接续开发。

## 当前状态概览
- **最近更新时间**：2026-12-12
- **当前阶段**：第七阶段第 2 步（独立 AI 长期记忆系统 + 首页 AI 营养提醒）已完成

---

## 已完成阶段

### 阶段 1~6：基础架构、本地数据库、5 大页面与 Gemini 图文对话
- 完成 Tailwind CSS v4 深色科技风基础配置、Dexie `version(4)` 10 张本地数据表、5 大响应式导航、首页仪表盘、营养管理与常用食物收藏、趋势页每周柱状图/体重折线图/运动与身体状态/Open-Meteo 实时天气与运动指导、个人设置与 JSON 备份恢复、Vercel/Vite 双端 Gemini 安全代理（兼容 `AQ.` 密钥与 Windows 系统代理转发）及 `ChatPage` 图文持久化对话。

### 第七阶段第 1 步：AI 结构化确认卡片、一键入库与聊天排版优化
- 实现 `dailyfit-record` 结构化 JSON 解析、`SimpleMarkdown` 安全渲染与 `AiRecordCard` 可微调一键入库/修改/重新分析卡片。

### 第七阶段第 2 步：独立 AI 长期记忆系统与首页 AI 营养提醒
- 新建长期记忆管理引擎 `src/utils/memoryManager.ts`：
  - 规范 `AiMemoryCategory` 6 大分类：`habit`（饮食习惯）、`favorite`（常吃食物）、`nutrition`（营养特点）、`goal`（长期目标）、`summary`（历史总结）、`preference`（个人偏好/忌口）。
  - 实现 `selectRelevantMemories(queryText, allMemories, limit = 10)`：优先保留 `goal / preference / summary` 核心画像，并结合当前对话关键词命中度筛选最相关记忆，严格控制上下文长度。
  - 实现 `extractAndSaveMemories(userText, assistantText)`：对话结束后后台轻量异步调用 Gemini（低 token JSON 数组输出），提炼 0–2 条长期特征并与现有 `aiMemories` 去重合并写入 Dexie。
  - 已在 `src/utils/nutritionPrompt.ts` 与 `src/pages/ChatPage.tsx` 中接入相关记忆注入与后台自动提炼。
- 在 `src/pages/ProfilePage.tsx` 新增 **“AI 长期记忆管理”** 面板：
  - 按分类标签与更新时间展示所有 `aiMemories`，支持手动新增、在线编辑分类与内容、删除单条记忆。
  - 确认全库 JSON 导出（`exportAllData`）与覆盖恢复（`importAllData`）完整包含 `aiMemories` 表，并在恢复确认统计中计入记忆条数。
- 在 `src/pages/DashboardPage.tsx` 补全 **“AI 营养提醒”** 真实卡片：
  - 基于今日 `foodLogs`、`waterLogs` 与 `userProfile` 实时生成温和专业的本地提醒（零 API 消耗）。
  - 提供 **“生成 AI 深度点评”** 按钮，调用 Gemini 结合相关长期记忆生成今日个性化建议，并按日缓存于 `localStorage`。
- 已通过 `npm run build` 类型检查与打包构建（零报错）。

---

## 新增或修改的核心文件
- `src/types/dailyfit.ts`：**修改**，新增 `AiMemoryCategory` 联合类型并规范 `AiMemory.category`。
- `src/db/dailyfitDb.ts`：**修改**，新增 `deleteAiMemory(id)` 方法。
- `src/utils/memoryManager.ts`：**新增**，6 大记忆分类元数据、`selectRelevantMemories` 相关性筛选与 `extractAndSaveMemories` 后台提炼去重合并引擎。
- `src/utils/nutritionPrompt.ts`：**修改**，在 `systemInstruction` 中注入筛选后的相关长期记忆。
- `src/pages/ChatPage.tsx`：**修改**，发送对话前筛选注入相关记忆，回复完成后异步提炼长期记忆。
- `src/pages/ProfilePage.tsx`：**修改**，新增“AI 长期记忆管理”面板（列表、手动新增、编辑、删除）并更新备份条数统计。
- `src/pages/DashboardPage.tsx`：**修改**，新增“AI 营养提醒”卡片（实时本地提醒 + 一键生成并按日缓存 AI 深度点评）。
- `HANDOFF.md`：**更新**，记录第七阶段第 2 步完成情况。

---

## 数据结构变化（DailyFitDB v4）
- 数据库保持 `version(4)`（10 张表结构与索引不变）。
- `aiMemories.category` 规范为 `habit | favorite | nutrition | goal | summary | preference`。
- 新增 `localStorage` 缓存键：`dailyfit_ai_daily_insight_v1`（按日缓存首页 AI 深度点评）。

---

## 下一步待办
- 等待用户指定下一个具体小步骤（例如：启动本地服务实测长期记忆与首页点评，或进入第八阶段部署上线至 Vercel）。

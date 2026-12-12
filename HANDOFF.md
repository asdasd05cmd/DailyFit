# DailyFit 项目交接与进度记录（HANDOFF）

> 本文件用于在每个阶段完成后自动记录项目状态，方便随时回顾进度或在新对话中快速接续开发。

## 当前状态概览
- **最近更新时间**：2026-12-12
- **当前阶段**：第七阶段第 1 步（AI 结构化确认保存卡片与 Markdown 聊天排版）已完成

---

## 已完成阶段

### 阶段 1~6：基础架构、本地数据库、5 大页面与 Gemini 图文对话
- 完成 Tailwind CSS v4 深色科技风基础配置、Dexie `version(4)` 10 张本地数据表、5 大响应式导航、首页实时营养/饮水/体重/任务仪表盘、营养管理与常用食物收藏、趋势页每周柱状图/体重折线图/运动与身体状态/Open-Meteo 实时天气与运动指导、个人设置与 JSON 备份恢复、Vercel/Vite 双端 Gemini 安全代理与 `ChatPage` 图文持久化对话。

### 第七阶段第 1 步：AI 结构化确认卡片、一键入库与聊天排版优化
- 升级 `src/utils/nutritionPrompt.ts`：
  - 细化 Friendly-Professional 提示词规范：信息不足时先自然追问且不输出卡片；信息足够估算时在回复末尾附加 ` ```dailyfit-record ` JSON 代码块（支持 `food` 和 `activity` 两种结构）。
  - 新增 `parseDailyFitRecordFromReply()` 解析器，将原始 JSON 从正文剥离并校验规范化为前端交互卡片数据。
- 新增 `src/components/SimpleMarkdown.tsx`：轻量安全渲染 AI 回复中的加粗（`**文字**`）、无序/有序列表与小标题，不再露出原始星号。
- 新增 `src/components/AiRecordCard.tsx`：
  - 渲染“AI 估算值 · 确认后保存”交互卡片，支持直接微调餐次、食物名称、热量、蛋白质、脂肪、碳水（或运动项目、时长、消耗）。
  - 点击“确认保存”正式写入 Dexie 的 `foodLogs`（`source: 'ai_confirmed'`）或 `activityLogs`，卡片转为“已保存”状态；支持二次点击“修改”原地更新已存记录，或点击“让 AI 重新分析”将当前记录带回输入框修正。
- 优化 `src/pages/ChatPage.tsx`：接入 `SimpleMarkdown` 与 `AiRecordCard`，并修复窄屏下顶部“清空对话”按钮可能被裁切的布局问题。
- 已通过 `npm run build` 构建检查与浏览器端到端实测（真实文字分析 → 生成卡片 → 微调热量 → 确认保存 → 饮食页同步出现 `AI 确认` 记录，零报错）。

---

## 新增或修改的核心文件
- `src/types/dailyfit.ts`：**修改**，新增 `FoodRecordDraftItem`、`AiFoodRecordProposal`、`AiActivityRecordProposal`、`AiRecordProposal`，并在 `ChatMessage` 中扩展可选字段 `proposal?`、`savedStatus?`、`savedIds?`。
- `src/db/dailyfitDb.ts`：**修改**，新增 `updateChatMessage` 与 `updateActivityLog` 方法。
- `src/utils/nutritionPrompt.ts`：**修改**，升级系统提示词结构化输出约定并新增 `parseDailyFitRecordFromReply`。
- `src/components/SimpleMarkdown.tsx`：**新增**，轻量安全的 Markdown 加粗/列表渲染组件。
- `src/components/AiRecordCard.tsx`：**新增**，AI 食物/运动待确认卡片与一键入库/原地修改/重新分析组件。
- `src/pages/ChatPage.tsx`：**修改**，接入结构化卡片、Markdown 排版并优化窄屏顶部栏与输入框样式。
- `HANDOFF.md`：**更新**，记录第七阶段第 1 步完成情况。

---

## 数据结构变化（DailyFitDB v4）
- 数据库保持 `version(4)`（10 张表索引不变）。
- `chatMessages` 记录扩展 3 个可选字段：`proposal?`、`savedStatus?('pending'|'saved')`、`savedIds?(number[])`（完全向后兼容已有聊天记录）。

---

## 下一步待办
- 等待用户指定下一个具体小步骤（例如：第七阶段第 2 步——实现 `aiMemories` 长期记忆提取、注入对话与管理界面）。

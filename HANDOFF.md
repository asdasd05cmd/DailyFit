# DailyFit 项目交接与进度记录（HANDOFF）

> 本文件用于在每个阶段完成后自动记录项目状态，方便随时回顾进度或在新对话中快速接续开发。

## 当前状态概览
- **最近更新时间**：2026-12-12
- **当前阶段**：第五阶段第 4 步（实时天气运动指导 + Profile 个人设置与数据备份恢复）已完成

---

## 已完成阶段

### 阶段 1：Tailwind CSS v4 与图标库基础配置
- 安装 `tailwindcss`、`@tailwindcss/vite` 和 `lucide-react`，配置深色科技风基础配色（`#090B0E` / `#14181F` / `#34D399` / `#3B82F6`）。

### 阶段 2：项目规则、交接文档与安全忽略配置
- 写入项目协作规则 `.agents/rules/workflow.md`，创建初始 `HANDOFF.md`，并在 `.gitignore` 中补充 `.env` 及本地密钥文件忽略规则。

### 第四阶段第 1 步：Dexie 本地数据库与基础读写封装
- 安装 `dexie` 与 `dexie-react-hooks`，建立 `DailyFitDB` v1（6 张核心表）与 `ensureInitialData()` 初始化逻辑。

### 第四阶段第 2 步：饮水、任务、体重接入 Dexie 与体重趋势图
- 安装 `recharts`，新增本地时区日期工具 `src/utils/date.ts`。
- 实现首页饮水实时增减/撤销、每日任务增删改、体重摘要与快捷记录，以及趋势页体重记录与 7天/30天 Recharts 折线图。

### 第五阶段第 1 步：5 大响应式导航与 Nutrition 营养管理页
- 升级 `DailyFitDB` 至 `version(2)`，新增 `favoriteFoods` 表及 5 条默认收藏食物。
- 新建 `src/components/Layout.tsx`（电脑端左侧边栏 + 手机端底部 5-Tab 固定栏），补齐首页、AI 营养、饮食、趋势、我的 5 个入口。
- 实现 `src/pages/NutritionPage.tsx`（日期切换、常用食物一键收藏/添加/删除、四餐分区与添加/编辑/删除食物弹窗）。

### 第五阶段第 2 步：首页实时营养概览与趋势页每周营养/饮水图表
- 首页 `DashboardPage.tsx` 新增今日热量概览、三大营养素进度条及今日饮食完成情况卡片。
- 趋势页 `ProgressPage.tsx` 新增近 7 天每周营养总结柱状图和近 7 天饮水趋势蓝色柱状图。

### 第五阶段第 3 步：运动记录与身体状态记录
- 升级 `DailyFitDB` 至 `version(3)`，新增 `activityLogs` 和 `bodyStatusLogs` 两张表，并在趋势页实现运动记录与身体状态记录卡片。

### 第五阶段第 4 步：实时天气运动指导与 Profile 个人设置
- 新增免费免 Key 的 Open-Meteo 实时天气服务 `src/utils/weather.ts`（支持浏览器 Geolocation 定位 + Geocoding 城市搜索切换 + `localStorage` 缓存）。
- 新增运动推荐与分步指导引擎 `src/utils/workoutAdvisor.ts`，结合天气与最新 `BodyStatusLog` 生成 2 套室内/室外运动方案，含热身/核心/拉伸/非医疗安全提示，并封装为 `src/components/WeatherWorkoutPanel.tsx` 接入趋势页（支持一键“按此方案打卡”写入 `activityLogs`）与首页精简建议条。
- 完善 `src/pages/ProfilePage.tsx`：
  - 个人基础资料表单（昵称、性别、年龄、身高、当前/目标体重、活动水平）与 Mifflin-St Jeor 一键估算每日营养/饮水目标。
  - 每日热量、蛋白质、碳水、脂肪、饮水目标微调并实时写入 Dexie `userProfile`。
  - 数据备份与恢复：支持导出全库 `.json` 备份与校验后二次确认覆盖恢复。
  - 隐私与安全说明卡片（含未来 Gemini API Key 占位说明）及二次确认清空本地数据功能。
- 已通过 `npm run build` 构建检查与浏览器全流程实测（零报错）。

---

## 新增或修改的核心文件
- `src/types/dailyfit.ts`：**修改**，在 `UserProfile` 中新增可选字段 `nickname`、`gender`、`age`、`activityLevel`。
- `src/db/dailyfitDb.ts`：**修改**，新增 `exportAllData`、`validateBackupPayload`、`importAllData`、`clearAllLocalData` 全库备份恢复与清空方法。
- `src/utils/weather.ts`：**新增**，Open-Meteo 实时天气查询、城市搜索、定位封装与本地缓存。
- `src/utils/workoutAdvisor.ts`：**新增**，结合天气与身体状态的运动方案推荐与分步指导引擎。
- `src/components/WeatherWorkoutPanel.tsx`：**新增**，天气卡片、城市搜索、2 套推荐方案（可展开指导 + 一键打卡）。
- `src/pages/ProgressPage.tsx`：**修改**，在运动模块上方接入 `WeatherWorkoutPanel`。
- `src/pages/DashboardPage.tsx`：**修改**，在顶部增加精简天气与今日运动推荐提示条。
- `src/pages/ProfilePage.tsx`：**重写**，实现个人资料、目标估算保存、JSON 导出/恢复与隐私安全设置。
- `HANDOFF.md`：**更新**，记录第五阶段第 4 步完成情况。

---

## 数据结构变化（DailyFitDB v3）
- 数据库保持 `version(3)`（9 张表索引不变）。
- `userProfile` 记录扩展 4 个可选属性：`nickname?`、`gender?`、`age?`、`activityLevel?`（向后兼容旧记录）。

---

## 下一步待办
- 等待用户指定下一个具体小步骤（例如：第六阶段——在 `ProfilePage` 接入本地 Gemini API Key 配置，并在 `ChatPage` 实现 AI 营养对话与食物识别入库）。

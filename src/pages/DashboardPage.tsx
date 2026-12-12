import { useMemo, useState, type FormEvent } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Circle,
  CloudSun,
  Coffee,
  Droplets,
  Flame,
  ListChecks,
  Loader2,
  Moon,
  Plus,
  RotateCcw,
  Scale,
  Sparkles,
  Sun,
  Trash2,
  TrendingDown,
  TrendingUp,
  Utensils,
} from 'lucide-react'
import {
  addDailyTask,
  addWaterLog,
  db,
  deleteDailyTask,
  toggleDailyTask,
  undoLastWaterLog,
  upsertWeightLogByDate,
} from '../db/dailyfitDb'
import type { MealType } from '../types/dailyfit'
import { getLocalDateString } from '../utils/date'
import {
  callGemini,
  extractGeminiText,
  isGeminiTruncated,
} from '../utils/geminiClient'
import {
  getMemoryCategoryMeta,
  selectRelevantMemories,
} from '../utils/memoryManager'
import { loadCachedWeather } from '../utils/weather'
import { generateWorkoutRecommendations } from '../utils/workoutAdvisor'

interface CachedDailyInsight {
  date: string
  text: string
  generatedAt: number
}

const DAILY_INSIGHT_CACHE_KEY = 'dailyfit_ai_daily_insight_v1'

function loadTodayCachedInsight(today: string): CachedDailyInsight | null {
  try {
    const raw = window.localStorage.getItem(DAILY_INSIGHT_CACHE_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw) as CachedDailyInsight
    if (parsed.date === today && typeof parsed.text === 'string') {
      return parsed
    }
    return null
  } catch {
    return null
  }
}

function saveTodayCachedInsight(insight: CachedDailyInsight): void {
  try {
    window.localStorage.setItem(DAILY_INSIGHT_CACHE_KEY, JSON.stringify(insight))
  } catch {
    // 忽略隐私模式下 localStorage 写入失败
  }
}

interface DashboardPageProps {
  onNavigateToProgress?: () => void
  onNavigateToNutrition?: () => void
}

const MEAL_META: Array<{
  type: MealType
  label: string
  icon: typeof Sun
}> = [
  { type: 'breakfast', label: '早餐', icon: Coffee },
  { type: 'lunch', label: '午餐', icon: Sun },
  { type: 'dinner', label: '晚餐', icon: Moon },
  { type: 'snack', label: '加餐', icon: Utensils },
]

export function DashboardPage({
  onNavigateToProgress,
  onNavigateToNutrition,
}: DashboardPageProps) {
  const today = getLocalDateString()

  const profile = useLiveQuery(() => db.userProfile.orderBy('id').first(), [])
  const todayFoodLogs = useLiveQuery(
    () => db.foodLogs.where('date').equals(today).toArray(),
    [today],
  )
  const todayWaterLogs = useLiveQuery(
    () => db.waterLogs.where('date').equals(today).sortBy('createdAt'),
    [today],
  )
  const todayTasks = useLiveQuery(
    () => db.dailyTasks.where('date').equals(today).sortBy('createdAt'),
    [today],
  )
  const recentWeights = useLiveQuery(
    () => db.weightLogs.orderBy('date').reverse().limit(2).toArray(),
    [],
  )
  const latestBodyStatus = useLiveQuery(
    () => db.bodyStatusLogs.orderBy('createdAt').reverse().first(),
    [],
  )
  const allMemories = useLiveQuery(() => db.aiMemories.toArray(), [])

  const [aiInsight, setAiInsight] = useState<CachedDailyInsight | null>(() =>
    loadTodayCachedInsight(today),
  )
  const [isGeneratingInsight, setIsGeneratingInsight] = useState(false)
  const [insightError, setInsightError] = useState<string | null>(null)

  const cachedWeather = useMemo(() => loadCachedWeather(), [])
  const topWorkout = useMemo(
    () => generateWorkoutRecommendations(cachedWeather, latestBodyStatus)[0],
    [cachedWeather, latestBodyStatus],
  )

  const [newTaskTitle, setNewTaskTitle] = useState('')
  const [quickWeight, setQuickWeight] = useState('')
  const [showQuickWeightForm, setShowQuickWeightForm] = useState(false)
  const [weightMessage, setWeightMessage] = useState<string | null>(null)

  // 今日营养统计
  const calorieTarget = profile?.dailyCalorieTarget ?? 2000
  const proteinTarget = profile?.dailyProteinTargetG ?? 130
  const carbsTarget = profile?.dailyCarbsTargetG ?? 225
  const fatTarget = profile?.dailyFatTargetG ?? 65

  const nutritionStats = useMemo(() => {
    const logs = todayFoodLogs ?? []
    const mealTotals: Record<MealType, { count: number; calories: number }> = {
      breakfast: { count: 0, calories: 0 },
      lunch: { count: 0, calories: 0 },
      dinner: { count: 0, calories: 0 },
      snack: { count: 0, calories: 0 },
    }

    let calories = 0
    let proteinG = 0
    let carbsG = 0
    let fatG = 0

    for (const item of logs) {
      calories += item.calories
      proteinG += item.proteinG
      carbsG += item.carbsG
      fatG += item.fatG
      mealTotals[item.mealType].count += 1
      mealTotals[item.mealType].calories += item.calories
    }

    return {
      calories: Math.round(calories),
      proteinG: Number(proteinG.toFixed(1)),
      carbsG: Number(carbsG.toFixed(1)),
      fatG: Number(fatG.toFixed(1)),
      mealTotals,
    }
  }, [todayFoodLogs])

  const calorieRemaining = calorieTarget - nutritionStats.calories
  const isCalorieOver = calorieRemaining < 0
  const caloriePercent = Math.min(
    100,
    Math.round((nutritionStats.calories / Math.max(calorieTarget, 1)) * 100),
  )

  const macroRows = [
    {
      label: '蛋白质',
      current: nutritionStats.proteinG,
      target: proteinTarget,
      barClass: 'bg-[#34D399]',
      textClass: 'text-[#34D399]',
    },
    {
      label: '碳水',
      current: nutritionStats.carbsG,
      target: carbsTarget,
      barClass: 'bg-[#3B82F6]',
      textClass: 'text-[#3B82F6]',
    },
    {
      label: '脂肪',
      current: nutritionStats.fatG,
      target: fatTarget,
      barClass: 'bg-emerald-300',
      textClass: 'text-emerald-300',
    },
  ]

  // 饮水统计
  const waterTargetMl = profile?.dailyWaterTargetMl ?? 2000
  const totalWaterMl = (todayWaterLogs ?? []).reduce(
    (sum, log) => sum + log.amountMl,
    0,
  )
  const waterPercent = Math.min(
    100,
    Math.round((totalWaterMl / Math.max(waterTargetMl, 1)) * 100),
  )

  // 任务统计
  const tasks = todayTasks ?? []
  const completedTaskCount = tasks.filter((t) => t.completed).length

  // 体重摘要
  const latestWeight = recentWeights?.[0]
  const previousWeight = recentWeights?.[1]
  const weightDelta =
    latestWeight && previousWeight
      ? Number((latestWeight.weightKg - previousWeight.weightKg).toFixed(1))
      : null

  // 本地实时营养提醒（Balanced 适度主动原则，零 API 消耗）
  const localReminders = useMemo(() => {
    const tips: Array<{ level: 'good' | 'info' | 'warn'; text: string }> = []

    if (nutritionStats.calories === 0) {
      tips.push({
        level: 'info',
        text: '今天还没有记录饮食，点击下方任意餐次即可开始追踪今日热量与营养。',
      })
    } else if (isCalorieOver) {
      tips.push({
        level: 'warn',
        text: `今日热量已略超出目标 ${Math.abs(calorieRemaining)} kcal，不必焦虑，下一餐可适当增加蔬菜与清淡蛋白，保持长期节奏更重要。`,
      })
    } else if (calorieRemaining <= 250) {
      tips.push({
        level: 'good',
        text: `今日热量进度已非常接近目标（仅余 ${calorieRemaining} kcal），控制得很稳！`,
      })
    }

    const proteinRatio =
      nutritionStats.proteinG / Math.max(proteinTarget, 1)
    if (nutritionStats.calories > 0 && proteinRatio < 0.5) {
      const gap = Math.max(0, Math.round(proteinTarget - nutritionStats.proteinG))
      tips.push({
        level: 'info',
        text: `今日蛋白质摄入偏低（还差约 ${gap}g），下一餐可优先补充鸡蛋、鸡胸肉、鱼虾或豆制品。`,
      })
    } else if (proteinRatio >= 0.9) {
      tips.push({
        level: 'good',
        text: `今日蛋白质已达标 ${Math.round(proteinRatio * 100)}%，有助于保持肌肉量与饱腹感。`,
      })
    }

    if (waterPercent >= 100) {
      tips.push({
        level: 'good',
        text: `今日饮水已达成 ${waterTargetMl} ml 目标，继续保持！`,
      })
    } else if (waterPercent < 50) {
      const waterGap = Math.max(0, waterTargetMl - totalWaterMl)
      tips.push({
        level: 'info',
        text: `今日饮水进度 ${waterPercent}%（还差 ${waterGap} ml），记得顺手喝一杯温水。`,
      })
    }

    return tips.slice(0, 3)
  }, [
    nutritionStats.calories,
    nutritionStats.proteinG,
    isCalorieOver,
    calorieRemaining,
    proteinTarget,
    waterPercent,
    waterTargetMl,
    totalWaterMl,
  ])

  async function handleGenerateAiInsight() {
    if (isGeneratingInsight) return
    setIsGeneratingInsight(true)
    setInsightError(null)

    try {
      const relevantMemories = selectRelevantMemories(
        '今日营养 蛋白质 热量 饮水 饮食建议 忌口 目标',
        allMemories ?? [],
        8,
      )

      const memoryText =
        relevantMemories.length > 0
          ? relevantMemories
              .map(
                (m) =>
                  `- [${getMemoryCategoryMeta(m.category).label}] ${m.content}`,
              )
              .join('\n')
          : '暂无已保存的长期记忆'

      const prompt = `你是 DailyFit 的友好专业 AI 营养师。请结合以下用户的今日实时数据与长期记忆，用 2-3 句自然、温和、实用的简体中文，给出今日个性化营养点评与下一餐/补水小建议（不要使用 Markdown 星号或复杂列表，直接输出通顺短句，严禁医疗诊断或极端节食建议）。

用户昵称：${profile?.nickname || '朋友'}
今日热量：已摄入 ${nutritionStats.calories} / 目标 ${calorieTarget} kcal
三大营养素：蛋白质 ${nutritionStats.proteinG}/${proteinTarget}g、碳水 ${nutritionStats.carbsG}/${carbsTarget}g、脂肪 ${nutritionStats.fatG}/${fatTarget}g
今日饮水：${totalWaterMl} / ${waterTargetMl} ml
用户长期记忆：
${memoryText}`

      const response = await callGemini({
        contents: [{ role: 'user', parts: [{ text: prompt }] }],
        generationConfig: {
          temperature: 0.6,
          maxOutputTokens: 2048,
        },
      })

      if (isGeminiTruncated(response)) {
        throw new Error('AI 点评输出未完整结束，请点击“生成 AI 深度点评”重试')
      }

      const text = extractGeminiText(response).replace(/\*\*/g, '').trim()
      if (!text || text.length < 10) {
        throw new Error('AI 未返回完整点评，请重试')
      }

      const cached: CachedDailyInsight = {
        date: today,
        text,
        generatedAt: Date.now(),
      }
      saveTodayCachedInsight(cached)
      setAiInsight(cached)
    } catch (err) {
      setInsightError(
        err instanceof Error
          ? err.message
          : '生成 AI 点评失败，请检查「我的」页面中的 Gemini API Key 配置',
      )
    } finally {
      setIsGeneratingInsight(false)
    }
  }

  async function handleAddWater(amountMl: number) {
    await addWaterLog(amountMl, today)
  }

  async function handleUndoWater() {
    await undoLastWaterLog(today)
  }

  async function handleAddTask(e: FormEvent) {
    e.preventDefault()
    const trimmed = newTaskTitle.trim()
    if (!trimmed) return
    await addDailyTask(trimmed, today)
    setNewTaskTitle('')
  }

  async function handleQuickWeightSubmit(e: FormEvent) {
    e.preventDefault()
    const parsed = Number.parseFloat(quickWeight)
    if (Number.isNaN(parsed) || parsed <= 0 || parsed > 500) {
      return
    }
    await upsertWeightLogByDate(Number(parsed.toFixed(1)), undefined, today)
    setQuickWeight('')
    setShowQuickWeightForm(false)
    setWeightMessage(`已记录今日体重 ${parsed.toFixed(1)} kg`)
    window.setTimeout(() => setWeightMessage(null), 2500)
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div>
          <p className="text-xs uppercase tracking-wider text-gray-400">
            今日概览 · {today}
          </p>
          <h1 className="text-2xl font-bold tracking-tight text-white mt-1">
            DailyFit 仪表盘
          </h1>
        </div>
        <span className="inline-flex items-center rounded-full bg-[#34D399]/10 px-3 py-1 text-xs font-medium text-[#34D399] border border-[#34D399]/25">
          本地数据实时同步
        </span>
      </div>

      {/* 精简天气与今日运动建议条 */}
      <section className="rounded-2xl bg-[#14181F] border border-white/10 p-4 sm:p-5 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-start gap-3 min-w-0 flex-1">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#3B82F6]/15 text-[#3B82F6] border border-[#3B82F6]/30">
            <CloudSun className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-sm font-semibold text-white">
                今日推荐：{topWorkout.title}
              </span>
              {cachedWeather ? (
                <span className="rounded-full bg-white/5 px-2 py-0.5 text-[11px] text-gray-300 border border-white/10 tabular-nums">
                  {cachedWeather.cityName} {cachedWeather.temperatureC}°C ·{' '}
                  {cachedWeather.conditionLabel}
                </span>
              ) : (
                <span className="rounded-full bg-[#3B82F6]/15 px-2 py-0.5 text-[11px] text-[#3B82F6]">
                  去趋势页定位天气
                </span>
              )}
            </div>
            <p className="text-xs text-gray-400 mt-1 line-clamp-2">
              {topWorkout.reason}
            </p>
          </div>
        </div>

        {onNavigateToProgress && (
          <button
            type="button"
            onClick={onNavigateToProgress}
            className="inline-flex items-center gap-1 rounded-xl bg-[#34D399]/15 hover:bg-[#34D399]/25 text-[#34D399] border border-[#34D399]/30 px-3.5 py-2 text-xs font-medium transition cursor-pointer shrink-0"
          >
            查看指导与打卡
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        )}
      </section>

      {/* AI 营养提醒卡片 */}
      <section className="rounded-2xl bg-[#14181F] border border-[#34D399]/25 p-5 sm:p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#34D399]/15 text-[#34D399] border border-[#34D399]/30">
              <Sparkles className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-semibold text-white">AI 营养提醒</h2>
              <p className="text-xs text-gray-400">
                结合今日实时进度与个人长期记忆
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => void handleGenerateAiInsight()}
            disabled={isGeneratingInsight}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#34D399]/15 hover:bg-[#34D399]/25 disabled:opacity-50 text-[#34D399] border border-[#34D399]/35 px-3.5 py-2 text-xs font-semibold transition cursor-pointer"
          >
            {isGeneratingInsight ? (
              <>
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                正在生成...
              </>
            ) : (
              <>
                <Sparkles className="w-3.5 h-3.5" />
                {aiInsight ? '重新生成 AI 点评' : '生成 AI 深度点评'}
              </>
            )}
          </button>
        </div>

        {/* 本地实时温和提醒列表 */}
        <ul className="space-y-2">
          {localReminders.map((item, idx) => (
            <li
              key={idx}
              className="flex items-start gap-2 rounded-xl bg-[#090B0E] border border-white/5 px-3.5 py-2.5 text-xs leading-relaxed text-gray-300"
            >
              <span
                className={`mt-1.5 h-1.5 w-1.5 rounded-full shrink-0 ${
                  item.level === 'good'
                    ? 'bg-[#34D399]'
                    : item.level === 'warn'
                      ? 'bg-amber-400'
                      : 'bg-[#3B82F6]'
                }`}
              />
              <span>{item.text}</span>
            </li>
          ))}
        </ul>

        {/* 缓存的 AI 深度点评展示区 */}
        {aiInsight && (
          <div className="rounded-xl bg-[#34D399]/10 border border-[#34D399]/30 p-4 space-y-1.5">
            <div className="flex items-center justify-between text-[11px] text-[#34D399]">
              <span className="font-semibold">AI 深度点评（今日已缓存）</span>
              <span className="opacity-80 tabular-nums">
                {new Date(aiInsight.generatedAt).toLocaleTimeString('zh-CN', {
                  hour: '2-digit',
                  minute: '2-digit',
                })}
              </span>
            </div>
            <p className="text-xs sm:text-sm text-gray-100 leading-relaxed">
              {aiInsight.text}
            </p>
          </div>
        )}

        {insightError && (
          <div className="flex items-start gap-2 rounded-xl bg-red-500/15 border border-red-500/30 px-3.5 py-2.5 text-xs text-red-300">
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{insightError}</span>
          </div>
        )}
      </section>

      {/* 今日热量概览 + 三大营养素进度条 */}
      <section className="rounded-2xl bg-[#14181F] border border-white/10 p-6">
        <div className="flex flex-wrap items-start justify-between gap-4 mb-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#34D399]/15 text-[#34D399] border border-[#34D399]/30">
              <Flame className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-semibold text-white">今日热量概览</h2>
              <p className="text-xs text-gray-400">
                实时汇总今日饮食记录
              </p>
            </div>
          </div>

          <span
            className={`inline-flex items-center rounded-full px-3 py-1 text-xs font-medium border ${
              isCalorieOver
                ? 'bg-red-500/15 text-red-400 border-red-500/30'
                : 'bg-[#34D399]/15 text-[#34D399] border-[#34D399]/30'
            }`}
          >
            {isCalorieOver
              ? `超出 ${Math.abs(calorieRemaining)} kcal`
              : `剩余可摄入 ${calorieRemaining} kcal`}
          </span>
        </div>

        <div className="flex items-baseline justify-between gap-2 mb-2.5">
          <div className="flex items-baseline gap-2">
            <span className="text-3xl font-bold text-white tabular-nums">
              {nutritionStats.calories}
            </span>
            <span className="text-sm text-gray-400">
              / {calorieTarget} kcal
            </span>
          </div>
          <span
            className={`text-sm font-semibold tabular-nums ${
              isCalorieOver ? 'text-red-400' : 'text-[#34D399]'
            }`}
          >
            {caloriePercent}%
          </span>
        </div>

        <div className="h-3 w-full rounded-full bg-[#090B0E] overflow-hidden border border-white/5 mb-6">
          <div
            className={`h-full rounded-full transition-all duration-300 ${
              isCalorieOver ? 'bg-red-400' : 'bg-[#34D399]'
            }`}
            style={{ width: `${caloriePercent}%` }}
          />
        </div>

        {/* 三大营养素进度条 */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          {macroRows.map((macro) => {
            const pct = Math.min(
              100,
              Math.round((macro.current / Math.max(macro.target, 1)) * 100),
            )
            return (
              <div
                key={macro.label}
                className="rounded-xl bg-[#090B0E] border border-white/5 p-3.5"
              >
                <div className="flex items-center justify-between text-xs mb-2">
                  <span className="text-gray-400">{macro.label}</span>
                  <span className={`font-semibold tabular-nums ${macro.textClass}`}>
                    {macro.current} / {macro.target} g
                  </span>
                </div>
                <div className="h-2 w-full rounded-full bg-[#14181F] overflow-hidden">
                  <div
                    className={`h-full rounded-full transition-all duration-300 ${macro.barClass}`}
                    style={{ width: `${pct}%` }}
                  />
                </div>
              </div>
            )
          })}
        </div>
      </section>

      {/* 今日饮食完成情况卡片 */}
      <section className="rounded-2xl bg-[#14181F] border border-white/10 p-6">
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#3B82F6]/15 text-[#3B82F6] border border-[#3B82F6]/30">
              <Utensils className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-semibold text-white">
                今日饮食完成情况
              </h2>
              <p className="text-xs text-gray-400">点击任意餐次前往记录</p>
            </div>
          </div>

          {onNavigateToNutrition && (
            <button
              type="button"
              onClick={onNavigateToNutrition}
              className="inline-flex items-center gap-1 text-xs font-medium text-[#34D399] hover:text-emerald-300 transition cursor-pointer"
            >
              去饮食页
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          {MEAL_META.map((meal) => {
            const Icon = meal.icon
            const stat = nutritionStats.mealTotals[meal.type]
            const isLogged = stat.count > 0

            return (
              <button
                key={meal.type}
                type="button"
                onClick={onNavigateToNutrition}
                className="text-left rounded-xl bg-[#090B0E] border border-white/5 hover:border-[#34D399]/35 p-3.5 transition cursor-pointer"
              >
                <div className="flex items-center justify-between mb-2">
                  <span className="inline-flex items-center gap-1.5 text-sm font-medium text-white">
                    <Icon className="w-4 h-4 text-[#3B82F6]" />
                    {meal.label}
                  </span>
                  <span
                    className={`rounded-full px-2 py-0.5 text-[10px] font-medium ${
                      isLogged
                        ? 'bg-[#34D399]/15 text-[#34D399]'
                        : 'bg-white/5 text-gray-500'
                    }`}
                  >
                    {isLogged ? '已记录' : '未记录'}
                  </span>
                </div>
                <p className="text-base font-bold text-gray-100 tabular-nums">
                  {stat.calories}{' '}
                  <span className="text-xs font-normal text-gray-500">kcal</span>
                </p>
              </button>
            )
          })}
        </div>
      </section>

      {/* 饮水量 + 体重摘要卡片 */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
        {/* 饮水量卡片 */}
        <section className="rounded-2xl bg-[#14181F] border border-white/10 p-6 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between mb-4">
              <div className="flex items-center gap-2.5">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#3B82F6]/15 text-[#3B82F6] border border-[#3B82F6]/30">
                  <Droplets className="w-5 h-5" />
                </div>
                <div>
                  <h2 className="text-base font-semibold text-white">今日饮水</h2>
                  <p className="text-xs text-gray-400">目标 {waterTargetMl} ml</p>
                </div>
              </div>
              <span className="text-sm font-semibold text-[#3B82F6]">
                {waterPercent}%
              </span>
            </div>

            <div className="flex items-baseline gap-2 mb-3">
              <span className="text-3xl font-bold text-white tabular-nums">
                {totalWaterMl}
              </span>
              <span className="text-sm text-gray-400">
                / {waterTargetMl} ml
              </span>
            </div>

            <div className="h-2.5 w-full rounded-full bg-[#090B0E] overflow-hidden border border-white/5">
              <div
                className="h-full rounded-full bg-gradient-to-r from-[#3B82F6] to-[#34D399] transition-all duration-300"
                style={{ width: `${waterPercent}%` }}
              />
            </div>
          </div>

          <div className="mt-5 flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={() => void handleAddWater(250)}
              className="flex-1 min-w-[92px] rounded-xl bg-[#3B82F6]/15 hover:bg-[#3B82F6]/25 text-[#3B82F6] border border-[#3B82F6]/30 px-3 py-2 text-sm font-medium transition cursor-pointer"
            >
              +250 ml
            </button>
            <button
              type="button"
              onClick={() => void handleAddWater(500)}
              className="flex-1 min-w-[92px] rounded-xl bg-[#34D399]/15 hover:bg-[#34D399]/25 text-[#34D399] border border-[#34D399]/30 px-3 py-2 text-sm font-medium transition cursor-pointer"
            >
              +500 ml
            </button>
            <button
              type="button"
              onClick={() => void handleUndoWater()}
              disabled={!todayWaterLogs || todayWaterLogs.length === 0}
              className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-white/5 hover:bg-white/10 disabled:opacity-40 disabled:cursor-not-allowed text-gray-300 border border-white/10 px-3 py-2 text-sm transition cursor-pointer"
              title="撤销今天最近一条饮水记录"
            >
              <RotateCcw className="w-4 h-4" />
              撤销上一条
            </button>
          </div>
        </section>

        {/* 体重摘要卡片 */}
        <section className="rounded-2xl bg-[#14181F] border border-white/10 p-6 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between mb-4">
              <div className="flex items-center gap-2.5">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#34D399]/15 text-[#34D399] border border-[#34D399]/30">
                  <Scale className="w-5 h-5" />
                </div>
                <div>
                  <h2 className="text-base font-semibold text-white">体重摘要</h2>
                  <p className="text-xs text-gray-400">
                    目标 {profile?.targetWeightKg ?? 60} kg
                  </p>
                </div>
              </div>
              {onNavigateToProgress && (
                <button
                  type="button"
                  onClick={onNavigateToProgress}
                  className="inline-flex items-center gap-1 text-xs font-medium text-[#3B82F6] hover:text-[#60A5FA] transition cursor-pointer"
                >
                  查看趋势
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            {latestWeight ? (
              <div className="space-y-2">
                <div className="flex items-baseline gap-3">
                  <span className="text-3xl font-bold text-white tabular-nums">
                    {latestWeight.weightKg.toFixed(1)}
                  </span>
                  <span className="text-sm text-gray-400">kg</span>

                  {weightDelta !== null ? (
                    <span
                      className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-medium border ${
                        weightDelta <= 0
                          ? 'bg-[#34D399]/15 text-[#34D399] border-[#34D399]/30'
                          : 'bg-[#3B82F6]/15 text-[#3B82F6] border-[#3B82F6]/30'
                      }`}
                    >
                      {weightDelta <= 0 ? (
                        <TrendingDown className="w-3.5 h-3.5" />
                      ) : (
                        <TrendingUp className="w-3.5 h-3.5" />
                      )}
                      {weightDelta > 0 ? `+${weightDelta}` : weightDelta} kg
                    </span>
                  ) : (
                    <span className="text-xs text-gray-500">
                      再记一次即可对比变化
                    </span>
                  )}
                </div>
                <p className="text-xs text-gray-400">
                  最近记录：{latestWeight.date}
                  {latestWeight.note ? ` · ${latestWeight.note}` : ''}
                </p>
              </div>
            ) : (
              <div className="py-2">
                <p className="text-lg font-medium text-gray-300">暂无体重记录</p>
                <p className="text-xs text-gray-500 mt-1">
                  点击下方按钮快速记下今天的第一条体重数据
                </p>
              </div>
            )}
          </div>

          <div className="mt-5">
            {showQuickWeightForm ? (
              <form
                onSubmit={(e) => void handleQuickWeightSubmit(e)}
                className="flex items-center gap-2"
              >
                <input
                  type="number"
                  step="0.1"
                  min="20"
                  max="300"
                  required
                  value={quickWeight}
                  onChange={(e) => setQuickWeight(e.target.value)}
                  placeholder="例如 64.5"
                  aria-label="今日体重（kg）"
                  className="flex-1 rounded-xl bg-[#090B0E] border border-white/15 px-3 py-2 text-sm text-white placeholder-gray-500 focus:outline-none focus:border-[#34D399]"
                />
                <button
                  type="submit"
                  className="rounded-xl bg-[#34D399] hover:bg-[#10B981] text-[#090B0E] font-semibold px-4 py-2 text-sm transition cursor-pointer"
                >
                  保存
                </button>
                <button
                  type="button"
                  onClick={() => setShowQuickWeightForm(false)}
                  className="rounded-xl bg-white/5 hover:bg-white/10 text-gray-300 px-3 py-2 text-sm transition cursor-pointer"
                >
                  取消
                </button>
              </form>
            ) : (
              <div className="flex items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => setShowQuickWeightForm(true)}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#34D399]/15 hover:bg-[#34D399]/25 text-[#34D399] border border-[#34D399]/30 px-4 py-2 text-sm font-medium transition cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                  快捷记录今日体重
                </button>
                {weightMessage && (
                  <span className="text-xs text-[#34D399]">{weightMessage}</span>
                )}
              </div>
            )}
          </div>
        </section>
      </div>

      {/* 每日任务清单卡片 */}
      <section className="rounded-2xl bg-[#14181F] border border-white/10 p-6">
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#34D399]/15 text-[#34D399] border border-[#34D399]/30">
              <ListChecks className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-semibold text-white">每日任务清单</h2>
              <p className="text-xs text-gray-400">
                已完成 {completedTaskCount} / {tasks.length} 项
              </p>
            </div>
          </div>
        </div>

        <form
          onSubmit={(e) => void handleAddTask(e)}
          className="flex items-center gap-2.5 mb-4"
        >
          <input
            type="text"
            value={newTaskTitle}
            onChange={(e) => setNewTaskTitle(e.target.value)}
            placeholder="添加一条今日健康小任务..."
            aria-label="新增每日任务"
            className="flex-1 rounded-xl bg-[#090B0E] border border-white/10 px-4 py-2.5 text-sm text-white placeholder-gray-500 focus:outline-none focus:border-[#34D399]"
          />
          <button
            type="submit"
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#34D399] hover:bg-[#10B981] text-[#090B0E] font-semibold px-4 py-2.5 text-sm transition cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            新增
          </button>
        </form>

        {tasks.length === 0 ? (
          <div className="rounded-xl bg-[#090B0E] border border-dashed border-white/10 p-6 text-center text-sm text-gray-500">
            今天还没有任务，在上方输入框添加一条吧
          </div>
        ) : (
          <ul className="space-y-2">
            {tasks.map((task) => (
              <li
                key={task.id}
                className="group flex items-center justify-between gap-3 rounded-xl bg-[#090B0E] border border-white/5 px-4 py-3 hover:border-white/15 transition"
              >
                <button
                  type="button"
                  onClick={() =>
                    task.id !== undefined &&
                    void toggleDailyTask(task.id, !task.completed)
                  }
                  className="flex flex-1 items-center gap-3 text-left cursor-pointer"
                >
                  {task.completed ? (
                    <CheckCircle2 className="w-5 h-5 text-[#34D399] shrink-0" />
                  ) : (
                    <Circle className="w-5 h-5 text-gray-500 group-hover:text-gray-300 shrink-0" />
                  )}
                  <span
                    className={`text-sm transition ${
                      task.completed
                        ? 'line-through text-gray-500'
                        : 'text-gray-200'
                    }`}
                  >
                    {task.title}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() =>
                    task.id !== undefined && void deleteDailyTask(task.id)
                  }
                  aria-label={`删除任务：${task.title}`}
                  className="rounded-lg p-1.5 text-gray-500 hover:text-red-400 hover:bg-red-500/10 transition cursor-pointer"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  )
}

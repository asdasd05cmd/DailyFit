import { useMemo, useState, type FormEvent } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import {
  Bar,
  BarChart,
  CartesianGrid,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import {
  Calendar,
  Droplets,
  Dumbbell,
  Flame,
  HeartPulse,
  PlusCircle,
  Scale,
  Star,
  Trash2,
  TrendingUp,
} from 'lucide-react'
import {
  addActivityLog,
  addBodyStatusLog,
  db,
  deleteActivityLog,
  deleteBodyStatusLog,
  upsertWeightLogByDate,
} from '../db/dailyfitDb'
import { WeatherWorkoutPanel } from '../components/WeatherWorkoutPanel'
import type { EnergyLevel } from '../types/dailyfit'
import {
  formatShortDate,
  getDateDaysAgo,
  getLastNDates,
  getLocalDateString,
} from '../utils/date'

type RangeOption = 7 | 30

const MOOD_TAG_OPTIONS = [
  '精力充沛',
  '睡眠不足',
  '肌肉酸痛',
  '肠胃舒适',
  '状态平稳',
  '轻度疲劳',
]

const ENERGY_LABELS: Record<EnergyLevel, string> = {
  1: '很疲惫',
  2: '偏低',
  3: '一般',
  4: '良好',
  5: '充沛',
}

interface WeightChartPoint {
  date: string
  shortDate: string
  weightKg: number
  note?: string
}

interface NutritionDayPoint {
  date: string
  shortDate: string
  calories: number
  proteinG: number
  fatG: number
  carbsG: number
}

interface WaterDayPoint {
  date: string
  shortDate: string
  amountMl: number
  reachedTarget: boolean
}

function WeightChartTooltip({
  active,
  payload,
}: {
  active?: boolean
  payload?: Array<{ payload: WeightChartPoint }>
}) {
  if (!active || !payload || payload.length === 0) return null
  const point = payload[0].payload
  return (
    <div className="rounded-xl bg-[#090B0E] border border-[#34D399]/35 px-3.5 py-2.5 shadow-xl">
      <p className="text-xs text-gray-400">{point.date}</p>
      <p className="text-base font-bold text-[#34D399] mt-0.5 tabular-nums">
        {point.weightKg.toFixed(1)} kg
      </p>
      {point.note && (
        <p className="text-xs text-gray-300 mt-1 max-w-[180px] break-words">
          备注：{point.note}
        </p>
      )}
    </div>
  )
}

function NutritionBarTooltip({
  active,
  payload,
}: {
  active?: boolean
  payload?: Array<{ payload: NutritionDayPoint }>
}) {
  if (!active || !payload || payload.length === 0) return null
  const point = payload[0].payload
  return (
    <div className="rounded-xl bg-[#090B0E] border border-[#34D399]/35 px-3.5 py-2.5 shadow-xl">
      <p className="text-xs text-gray-400">{point.date}</p>
      <p className="text-base font-bold text-[#34D399] mt-0.5 tabular-nums">
        {point.calories} kcal
      </p>
      <p className="text-[11px] text-gray-300 mt-1 tabular-nums">
        蛋白 {point.proteinG}g · 脂肪 {point.fatG}g · 碳水 {point.carbsG}g
      </p>
    </div>
  )
}

function WaterBarTooltip({
  active,
  payload,
}: {
  active?: boolean
  payload?: Array<{ payload: WaterDayPoint }>
}) {
  if (!active || !payload || payload.length === 0) return null
  const point = payload[0].payload
  return (
    <div className="rounded-xl bg-[#090B0E] border border-[#3B82F6]/35 px-3.5 py-2.5 shadow-xl">
      <p className="text-xs text-gray-400">{point.date}</p>
      <p className="text-base font-bold text-[#3B82F6] mt-0.5 tabular-nums">
        {point.amountMl} ml
      </p>
      <p
        className={`text-[11px] mt-1 ${
          point.reachedTarget ? 'text-[#34D399]' : 'text-gray-400'
        }`}
      >
        {point.reachedTarget ? '已达成饮水目标' : '未达标'}
      </p>
    </div>
  )
}

export function ProgressPage() {
  const today = getLocalDateString()
  const sevenDayDates = useMemo(() => getLastNDates(7), [])
  const sevenDayStart = sevenDayDates[0]

  const [rangeDays, setRangeDays] = useState<RangeOption>(7)
  const [dateInput, setDateInput] = useState(today)
  const [weightInput, setWeightInput] = useState('')
  const [noteInput, setNoteInput] = useState('')
  const [feedback, setFeedback] = useState<string | null>(null)

  // 运动记录表单状态
  const [activityDate, setActivityDate] = useState(today)
  const [activityType, setActivityType] = useState('')
  const [activityDuration, setActivityDuration] = useState('')
  const [activityCalories, setActivityCalories] = useState('')
  const [activityFeedback, setActivityFeedback] = useState<string | null>(null)

  // 身体状态表单状态
  const [statusDate, setStatusDate] = useState(today)
  const [energyLevel, setEnergyLevel] = useState<EnergyLevel>(4)
  const [sleepHours, setSleepHours] = useState('')
  const [selectedTags, setSelectedTags] = useState<string[]>([])
  const [statusNote, setStatusNote] = useState('')
  const [statusFeedback, setStatusFeedback] = useState<string | null>(null)

  const profile = useLiveQuery(() => db.userProfile.orderBy('id').first(), [])
  const allWeightLogs = useLiveQuery(
    () => db.weightLogs.orderBy('date').toArray(),
    [],
  )
  const allActivityLogs = useLiveQuery(
    () => db.activityLogs.orderBy('date').reverse().toArray(),
    [],
  )
  const allBodyStatusLogs = useLiveQuery(
    () => db.bodyStatusLogs.orderBy('date').reverse().toArray(),
    [],
  )
  const weeklyFoodLogs = useLiveQuery(
    () =>
      db.foodLogs
        .where('date')
        .between(sevenDayStart, today, true, true)
        .toArray(),
    [sevenDayStart, today],
  )
  const weeklyWaterLogs = useLiveQuery(
    () =>
      db.waterLogs
        .where('date')
        .between(sevenDayStart, today, true, true)
        .toArray(),
    [sevenDayStart, today],
  )

  const calorieTarget = profile?.dailyCalorieTarget ?? 2000
  const waterTargetMl = profile?.dailyWaterTargetMl ?? 2000

  // 体重折线图数据
  const weightChartData = useMemo<WeightChartPoint[]>(() => {
    if (!allWeightLogs || allWeightLogs.length === 0) return []
    const cutoffDate = getDateDaysAgo(rangeDays - 1)
    return allWeightLogs
      .filter((log) => log.date >= cutoffDate)
      .map((log) => ({
        date: log.date,
        shortDate: formatShortDate(log.date),
        weightKg: log.weightKg,
        note: log.note,
      }))
  }, [allWeightLogs, rangeDays])

  const recentLogsDesc = useMemo(() => {
    if (!allWeightLogs) return []
    return [...allWeightLogs].reverse().slice(0, 10)
  }, [allWeightLogs])

  // 运动记录按日期+创建时间倒序，并统计近 7 天累计时长
  const { sortedActivities, weeklyActivityMinutes } = useMemo(() => {
    const list = [...(allActivityLogs ?? [])].sort((a, b) => {
      if (a.date !== b.date) return b.date.localeCompare(a.date)
      return b.createdAt - a.createdAt
    })
    const weeklyMin = list
      .filter((item) => item.date >= sevenDayStart && item.date <= today)
      .reduce((sum, item) => sum + item.durationMin, 0)
    return {
      sortedActivities: list.slice(0, 12),
      weeklyActivityMinutes: weeklyMin,
    }
  }, [allActivityLogs, sevenDayStart, today])

  // 身体状态按日期+创建时间倒序
  const sortedBodyStatuses = useMemo(() => {
    return [...(allBodyStatusLogs ?? [])]
      .sort((a, b) => {
        if (a.date !== b.date) return b.date.localeCompare(a.date)
        return b.createdAt - a.createdAt
      })
      .slice(0, 12)
  }, [allBodyStatusLogs])

  // 近 7 天营养柱状图与日均数据
  const { nutritionChartData, nutritionAvg } = useMemo(() => {
    const map = new Map<
      string,
      { calories: number; proteinG: number; fatG: number; carbsG: number }
    >()
    for (const date of sevenDayDates) {
      map.set(date, { calories: 0, proteinG: 0, fatG: 0, carbsG: 0 })
    }
    for (const log of weeklyFoodLogs ?? []) {
      const bucket = map.get(log.date)
      if (bucket) {
        bucket.calories += log.calories
        bucket.proteinG += log.proteinG
        bucket.fatG += log.fatG
        bucket.carbsG += log.carbsG
      }
    }

    let sumCal = 0
    let sumPro = 0
    let sumFat = 0
    let sumCarbs = 0

    const points: NutritionDayPoint[] = sevenDayDates.map((date) => {
      const b = map.get(date)!
      sumCal += b.calories
      sumPro += b.proteinG
      sumFat += b.fatG
      sumCarbs += b.carbsG
      return {
        date,
        shortDate: formatShortDate(date),
        calories: Math.round(b.calories),
        proteinG: Number(b.proteinG.toFixed(1)),
        fatG: Number(b.fatG.toFixed(1)),
        carbsG: Number(b.carbsG.toFixed(1)),
      }
    })

    return {
      nutritionChartData: points,
      nutritionAvg: {
        calories: Math.round(sumCal / 7),
        proteinG: Number((sumPro / 7).toFixed(1)),
        fatG: Number((sumFat / 7).toFixed(1)),
        carbsG: Number((sumCarbs / 7).toFixed(1)),
      },
    }
  }, [sevenDayDates, weeklyFoodLogs])

  // 近 7 天饮水柱状图与达标天数
  const { waterChartData, waterGoalMetDays } = useMemo(() => {
    const map = new Map<string, number>()
    for (const date of sevenDayDates) {
      map.set(date, 0)
    }
    for (const log of weeklyWaterLogs ?? []) {
      if (map.has(log.date)) {
        map.set(log.date, (map.get(log.date) ?? 0) + log.amountMl)
      }
    }

    let metCount = 0
    const points: WaterDayPoint[] = sevenDayDates.map((date) => {
      const amountMl = map.get(date) ?? 0
      const reachedTarget = amountMl >= waterTargetMl
      if (reachedTarget) metCount += 1
      return {
        date,
        shortDate: formatShortDate(date),
        amountMl,
        reachedTarget,
      }
    })

    return {
      waterChartData: points,
      waterGoalMetDays: metCount,
    }
  }, [sevenDayDates, weeklyWaterLogs, waterTargetMl])

  async function handleSubmitWeight(e: FormEvent) {
    e.preventDefault()
    const parsed = Number.parseFloat(weightInput)
    if (Number.isNaN(parsed) || parsed <= 0 || parsed > 500) {
      return
    }
    const normalized = Number(parsed.toFixed(1))
    await upsertWeightLogByDate(normalized, noteInput, dateInput || today)
    setWeightInput('')
    setNoteInput('')
    setFeedback(`已保存 ${dateInput || today} 体重：${normalized.toFixed(1)} kg`)
    window.setTimeout(() => setFeedback(null), 3000)
  }

  async function handleSubmitActivity(e: FormEvent) {
    e.preventDefault()
    const trimmedType = activityType.trim()
    const durationMin = Number.parseInt(activityDuration, 10)
    if (!trimmedType || Number.isNaN(durationMin) || durationMin <= 0) {
      return
    }
    const parsedCal = Number.parseInt(activityCalories, 10)
    const caloriesBurned =
      !Number.isNaN(parsedCal) && parsedCal > 0 ? parsedCal : undefined

    await addActivityLog({
      date: activityDate || today,
      typeName: trimmedType,
      durationMin,
      caloriesBurned,
    })

    setActivityType('')
    setActivityDuration('')
    setActivityCalories('')
    setActivityFeedback(`已记录运动「${trimmedType}」${durationMin} 分钟`)
    window.setTimeout(() => setActivityFeedback(null), 3000)
  }

  function toggleMoodTag(tag: string) {
    setSelectedTags((prev) =>
      prev.includes(tag) ? prev.filter((item) => item !== tag) : [...prev, tag],
    )
  }

  async function handleSubmitBodyStatus(e: FormEvent) {
    e.preventDefault()
    const parsedSleep = Number.parseFloat(sleepHours)
    const validSleep =
      !Number.isNaN(parsedSleep) && parsedSleep >= 0 && parsedSleep <= 24
        ? Number(parsedSleep.toFixed(1))
        : undefined

    await addBodyStatusLog({
      date: statusDate || today,
      energyLevel,
      sleepHours: validSleep,
      moodTags: selectedTags,
      note: statusNote,
    })

    setSleepHours('')
    setSelectedTags([])
    setStatusNote('')
    setStatusFeedback(`已记录 ${statusDate || today} 身体状态`)
    window.setTimeout(() => setStatusFeedback(null), 3000)
  }

  return (
    <div className="space-y-6">
      <div>
        <p className="text-xs uppercase tracking-wider text-gray-400">
          身体与营养趋势分析
        </p>
        <h1 className="text-2xl font-bold tracking-tight text-white mt-1">
          趋势与统计
        </h1>
      </div>

      {/* 每周营养总结模块（近 7 天热量柱状图） */}
      <section className="rounded-2xl bg-[#14181F] border border-white/10 p-6">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-5">
          <div className="flex items-center gap-2.5">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#34D399]/15 text-[#34D399] border border-[#34D399]/30">
              <Flame className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-semibold text-white">每周营养总结</h2>
              <p className="text-xs text-gray-400">
                近 7 天每日热量摄入（虚线为目标 {calorieTarget} kcal）
              </p>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mb-5">
          <div className="rounded-xl bg-[#090B0E] border border-white/5 p-3">
            <p className="text-[11px] text-gray-400">7 日日均热量</p>
            <p className="text-lg font-bold text-[#34D399] tabular-nums mt-0.5">
              {nutritionAvg.calories}
              <span className="text-xs font-normal text-gray-500 ml-1">kcal</span>
            </p>
          </div>
          <div className="rounded-xl bg-[#090B0E] border border-white/5 p-3">
            <p className="text-[11px] text-gray-400">日均蛋白质</p>
            <p className="text-lg font-bold text-white tabular-nums mt-0.5">
              {nutritionAvg.proteinG}
              <span className="text-xs font-normal text-gray-500 ml-1">g</span>
            </p>
          </div>
          <div className="rounded-xl bg-[#090B0E] border border-white/5 p-3">
            <p className="text-[11px] text-gray-400">日均脂肪</p>
            <p className="text-lg font-bold text-white tabular-nums mt-0.5">
              {nutritionAvg.fatG}
              <span className="text-xs font-normal text-gray-500 ml-1">g</span>
            </p>
          </div>
          <div className="rounded-xl bg-[#090B0E] border border-white/5 p-3">
            <p className="text-[11px] text-gray-400">日均碳水</p>
            <p className="text-lg font-bold text-white tabular-nums mt-0.5">
              {nutritionAvg.carbsG}
              <span className="text-xs font-normal text-gray-500 ml-1">g</span>
            </p>
          </div>
        </div>

        <div className="h-[240px] w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart
              data={nutritionChartData}
              margin={{ top: 14, right: 16, left: -12, bottom: 4 }}
            >
              <CartesianGrid
                stroke="#262C36"
                strokeDasharray="4 4"
                vertical={false}
              />
              <XAxis
                dataKey="shortDate"
                stroke="#6B7280"
                tick={{ fill: '#9CA3AF', fontSize: 12 }}
                tickLine={false}
                axisLine={{ stroke: '#262C36' }}
              />
              <YAxis
                stroke="#6B7280"
                tick={{ fill: '#9CA3AF', fontSize: 12 }}
                tickLine={false}
                axisLine={false}
                domain={[
                  0,
                  (dataMax: number) =>
                    Math.ceil(Math.max(dataMax, calorieTarget) * 1.15),
                ]}
              />
              <Tooltip
                content={<NutritionBarTooltip />}
                cursor={{ fill: 'rgba(255,255,255,0.04)' }}
              />
              <ReferenceLine
                y={calorieTarget}
                stroke="#3B82F6"
                strokeDasharray="5 5"
                label={{
                  value: `目标 ${calorieTarget}`,
                  position: 'insideTopRight',
                  fill: '#60A5FA',
                  fontSize: 11,
                }}
              />
              <Bar
                dataKey="calories"
                fill="#34D399"
                radius={[6, 6, 0, 0]}
                maxBarSize={36}
              />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </section>

      {/* 饮水趋势模块（近 7 天蓝色柱状图） */}
      <section className="rounded-2xl bg-[#14181F] border border-white/10 p-6">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-5">
          <div className="flex items-center gap-2.5">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#3B82F6]/15 text-[#3B82F6] border border-[#3B82F6]/30">
              <Droplets className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-semibold text-white">近 7 天饮水趋势</h2>
              <p className="text-xs text-gray-400">
                每日饮水总量（目标 {waterTargetMl} ml）
              </p>
            </div>
          </div>

          <span className="inline-flex items-center rounded-full bg-[#3B82F6]/15 px-3 py-1 text-xs font-medium text-[#3B82F6] border border-[#3B82F6]/30">
            饮水达标 {waterGoalMetDays} / 7 天
          </span>
        </div>

        <div className="h-[220px] w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart
              data={waterChartData}
              margin={{ top: 14, right: 16, left: -12, bottom: 4 }}
            >
              <CartesianGrid
                stroke="#262C36"
                strokeDasharray="4 4"
                vertical={false}
              />
              <XAxis
                dataKey="shortDate"
                stroke="#6B7280"
                tick={{ fill: '#9CA3AF', fontSize: 12 }}
                tickLine={false}
                axisLine={{ stroke: '#262C36' }}
              />
              <YAxis
                stroke="#6B7280"
                tick={{ fill: '#9CA3AF', fontSize: 12 }}
                tickLine={false}
                axisLine={false}
                domain={[
                  0,
                  (dataMax: number) =>
                    Math.ceil(Math.max(dataMax, waterTargetMl) * 1.15),
                ]}
              />
              <Tooltip
                content={<WaterBarTooltip />}
                cursor={{ fill: 'rgba(255,255,255,0.04)' }}
              />
              <ReferenceLine
                y={waterTargetMl}
                stroke="#34D399"
                strokeDasharray="5 5"
                label={{
                  value: `目标 ${waterTargetMl}ml`,
                  position: 'insideTopRight',
                  fill: '#34D399',
                  fontSize: 11,
                }}
              />
              <Bar
                dataKey="amountMl"
                fill="#3B82F6"
                radius={[6, 6, 0, 0]}
                maxBarSize={36}
              />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </section>

      {/* 记录体重表单卡片 */}
      <section className="rounded-2xl bg-[#14181F] border border-white/10 p-6">
        <div className="flex items-center gap-2.5 mb-4">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#34D399]/15 text-[#34D399] border border-[#34D399]/30">
            <PlusCircle className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-base font-semibold text-white">记录体重</h2>
            <p className="text-xs text-gray-400">
              同一天重复保存会自动更新当天记录
            </p>
          </div>
        </div>

        <form
          onSubmit={(e) => void handleSubmitWeight(e)}
          className="grid grid-cols-1 sm:grid-cols-12 gap-3"
        >
          <div className="sm:col-span-3">
            <label className="block text-xs text-gray-400 mb-1.5">日期</label>
            <input
              type="date"
              value={dateInput}
              onChange={(e) => setDateInput(e.target.value)}
              required
              className="w-full rounded-xl bg-[#090B0E] border border-white/10 px-3 py-2.5 text-sm text-white focus:outline-none focus:border-[#34D399]"
            />
          </div>

          <div className="sm:col-span-3">
            <label className="block text-xs text-gray-400 mb-1.5">
              体重（kg）
            </label>
            <input
              type="number"
              step="0.1"
              min="20"
              max="300"
              required
              value={weightInput}
              onChange={(e) => setWeightInput(e.target.value)}
              placeholder="例如 64.2"
              className="w-full rounded-xl bg-[#090B0E] border border-white/10 px-3 py-2.5 text-sm text-white placeholder-gray-500 focus:outline-none focus:border-[#34D399]"
            />
          </div>

          <div className="sm:col-span-4">
            <label className="block text-xs text-gray-400 mb-1.5">
              备注（可选）
            </label>
            <input
              type="text"
              value={noteInput}
              onChange={(e) => setNoteInput(e.target.value)}
              placeholder="例如 晨起空腹 / 晚间运动后"
              className="w-full rounded-xl bg-[#090B0E] border border-white/10 px-3 py-2.5 text-sm text-white placeholder-gray-500 focus:outline-none focus:border-[#34D399]"
            />
          </div>

          <div className="sm:col-span-2 flex items-end">
            <button
              type="submit"
              className="w-full rounded-xl bg-[#34D399] hover:bg-[#10B981] text-[#090B0E] font-semibold px-4 py-2.5 text-sm transition cursor-pointer"
            >
              保存记录
            </button>
          </div>
        </form>

        {feedback && (
          <p className="mt-3 text-xs text-[#34D399]">{feedback}</p>
        )}
      </section>

      {/* Recharts 体重趋势折线图卡片 */}
      <section className="rounded-2xl bg-[#14181F] border border-white/10 p-6">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-6">
          <div className="flex items-center gap-2.5">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#3B82F6]/15 text-[#3B82F6] border border-[#3B82F6]/30">
              <TrendingUp className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-semibold text-white">体重趋势图</h2>
              <p className="text-xs text-gray-400">
                最近 {rangeDays} 天变化曲线
              </p>
            </div>
          </div>

          <div className="inline-flex rounded-xl bg-[#090B0E] p-1 border border-white/10">
            <button
              type="button"
              onClick={() => setRangeDays(7)}
              className={`rounded-lg px-3.5 py-1.5 text-xs font-medium transition cursor-pointer ${
                rangeDays === 7
                  ? 'bg-[#34D399]/20 text-[#34D399] border border-[#34D399]/35'
                  : 'text-gray-400 hover:text-gray-200 border border-transparent'
              }`}
            >
              7 天
            </button>
            <button
              type="button"
              onClick={() => setRangeDays(30)}
              className={`rounded-lg px-3.5 py-1.5 text-xs font-medium transition cursor-pointer ${
                rangeDays === 30
                  ? 'bg-[#34D399]/20 text-[#34D399] border border-[#34D399]/35'
                  : 'text-gray-400 hover:text-gray-200 border border-transparent'
              }`}
            >
              30 天
            </button>
          </div>
        </div>

        {weightChartData.length === 0 ? (
          <div className="flex flex-col items-center justify-center rounded-xl bg-[#090B0E] border border-dashed border-white/10 py-14 px-6 text-center">
            <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[#34D399]/10 text-[#34D399] mb-3">
              <Scale className="w-6 h-6" />
            </div>
            <p className="text-sm font-medium text-gray-200">
              近 {rangeDays} 天还没有体重数据
            </p>
            <p className="text-xs text-gray-500 mt-1 max-w-xs">
              在上方输入今天的体重并点击“保存记录”，这里就会自动画出你的体重变化折线图。
            </p>
          </div>
        ) : (
          <div className="h-[260px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart
                data={weightChartData}
                margin={{ top: 12, right: 16, left: -12, bottom: 4 }}
              >
                <CartesianGrid
                  stroke="#262C36"
                  strokeDasharray="4 4"
                  vertical={false}
                />
                <XAxis
                  dataKey="shortDate"
                  stroke="#6B7280"
                  tick={{ fill: '#9CA3AF', fontSize: 12 }}
                  tickLine={false}
                  axisLine={{ stroke: '#262C36' }}
                />
                <YAxis
                  stroke="#6B7280"
                  tick={{ fill: '#9CA3AF', fontSize: 12 }}
                  tickLine={false}
                  axisLine={false}
                  domain={['dataMin - 1', 'dataMax + 1']}
                  tickFormatter={(value: number) => `${value.toFixed(1)}`}
                />
                <Tooltip content={<WeightChartTooltip />} />
                <Line
                  type="monotone"
                  dataKey="weightKg"
                  stroke="#34D399"
                  strokeWidth={2.5}
                  dot={{
                    r: 4,
                    fill: '#34D399',
                    stroke: '#090B0E',
                    strokeWidth: 2,
                  }}
                  activeDot={{
                    r: 6,
                    fill: '#34D399',
                    stroke: '#FFFFFF',
                    strokeWidth: 2,
                  }}
                />
              </LineChart>
            </ResponsiveContainer>
          </div>
        )}
      </section>

      {/* 最近体重记录明细 */}
      {recentLogsDesc.length > 0 && (
        <section className="rounded-2xl bg-[#14181F] border border-white/10 p-6">
          <div className="flex items-center gap-2 mb-4">
            <Calendar className="w-4 h-4 text-[#3B82F6]" />
            <h2 className="text-sm font-semibold text-white">最近记录明细</h2>
          </div>
          <ul className="divide-y divide-white/5">
            {recentLogsDesc.map((log) => (
              <li
                key={log.id}
                className="flex items-center justify-between py-2.5 text-sm"
              >
                <div className="flex items-center gap-3">
                  <span className="text-gray-400 tabular-nums">{log.date}</span>
                  {log.note && (
                    <span className="rounded-md bg-white/5 px-2 py-0.5 text-xs text-gray-300">
                      {log.note}
                    </span>
                  )}
                </div>
                <span className="font-semibold text-[#34D399] tabular-nums">
                  {log.weightKg.toFixed(1)} kg
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}

      {/* 天气与今日运动指导面板 */}
      <WeatherWorkoutPanel latestStatus={sortedBodyStatuses[0]} />

      {/* 运动记录卡片 */}
      <section className="rounded-2xl bg-[#14181F] border border-white/10 p-6">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#34D399]/15 text-[#34D399] border border-[#34D399]/30">
              <Dumbbell className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-semibold text-white">运动记录</h2>
              <p className="text-xs text-gray-400">
                记录日常训练与有氧活动
              </p>
            </div>
          </div>

          <span className="inline-flex items-center rounded-full bg-[#34D399]/15 px-3 py-1 text-xs font-medium text-[#34D399] border border-[#34D399]/30 tabular-nums">
            本周累计 {weeklyActivityMinutes} 分钟
          </span>
        </div>

        <form
          onSubmit={(e) => void handleSubmitActivity(e)}
          className="grid grid-cols-1 sm:grid-cols-12 gap-3 mb-4"
        >
          <div className="sm:col-span-3">
            <label className="block text-xs text-gray-400 mb-1.5">日期</label>
            <input
              type="date"
              value={activityDate}
              onChange={(e) => setActivityDate(e.target.value)}
              required
              className="w-full rounded-xl bg-[#090B0E] border border-white/10 px-3 py-2.5 text-sm text-white focus:outline-none focus:border-[#34D399]"
            />
          </div>
          <div className="sm:col-span-3">
            <label className="block text-xs text-gray-400 mb-1.5">
              运动名称
            </label>
            <input
              type="text"
              required
              value={activityType}
              onChange={(e) => setActivityType(e.target.value)}
              placeholder="例如 慢跑 / 力量训练"
              className="w-full rounded-xl bg-[#090B0E] border border-white/10 px-3 py-2.5 text-sm text-white placeholder-gray-500 focus:outline-none focus:border-[#34D399]"
            />
          </div>
          <div className="sm:col-span-2">
            <label className="block text-xs text-gray-400 mb-1.5">
              时长（分钟）
            </label>
            <input
              type="number"
              min="1"
              max="600"
              required
              value={activityDuration}
              onChange={(e) => setActivityDuration(e.target.value)}
              placeholder="30"
              className="w-full rounded-xl bg-[#090B0E] border border-white/10 px-3 py-2.5 text-sm text-white placeholder-gray-500 focus:outline-none focus:border-[#34D399]"
            />
          </div>
          <div className="sm:col-span-2">
            <label className="block text-xs text-gray-400 mb-1.5">
              消耗（kcal）
            </label>
            <input
              type="number"
              min="0"
              max="5000"
              value={activityCalories}
              onChange={(e) => setActivityCalories(e.target.value)}
              placeholder="可选"
              className="w-full rounded-xl bg-[#090B0E] border border-white/10 px-3 py-2.5 text-sm text-white placeholder-gray-500 focus:outline-none focus:border-[#34D399]"
            />
          </div>
          <div className="sm:col-span-2 flex items-end">
            <button
              type="submit"
              className="w-full rounded-xl bg-[#34D399] hover:bg-[#10B981] text-[#090B0E] font-semibold px-4 py-2.5 text-sm transition cursor-pointer"
            >
              记录运动
            </button>
          </div>
        </form>

        {activityFeedback && (
          <p className="mb-3 text-xs text-[#34D399]">{activityFeedback}</p>
        )}

        {sortedActivities.length === 0 ? (
          <div className="rounded-xl bg-[#090B0E] border border-dashed border-white/10 py-6 text-center text-xs text-gray-500">
            还没有运动记录，在上方记下你的第一次训练吧
          </div>
        ) : (
          <ul className="space-y-2">
            {sortedActivities.map((item) => (
              <li
                key={item.id}
                className="flex items-center justify-between gap-3 rounded-xl bg-[#090B0E] border border-white/5 px-4 py-3 hover:border-white/15 transition"
              >
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-medium text-white">
                      {item.typeName}
                    </span>
                    <span className="text-xs text-gray-400 tabular-nums">
                      {item.date}
                    </span>
                  </div>
                  <p className="text-xs text-gray-400 mt-0.5 tabular-nums">
                    时长{' '}
                    <span className="text-[#34D399] font-medium">
                      {item.durationMin} 分钟
                    </span>
                    {item.caloriesBurned !== undefined && (
                      <>
                        {' · '}消耗{' '}
                        <span className="text-[#3B82F6] font-medium">
                          {item.caloriesBurned} kcal
                        </span>
                      </>
                    )}
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() =>
                    item.id !== undefined && void deleteActivityLog(item.id)
                  }
                  aria-label={`删除运动记录：${item.typeName}`}
                  className="rounded-lg p-1.5 text-gray-500 hover:text-red-400 hover:bg-red-500/10 transition cursor-pointer"
                  title="删除"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>

      {/* 身体状态卡片 */}
      <section className="rounded-2xl bg-[#14181F] border border-white/10 p-6">
        <div className="flex items-center gap-2.5 mb-4">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#3B82F6]/15 text-[#3B82F6] border border-[#3B82F6]/30">
            <HeartPulse className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-base font-semibold text-white">身体状态</h2>
            <p className="text-xs text-gray-400">
              记录精力评分、睡眠时长与体感标签
            </p>
          </div>
        </div>

        <form
          onSubmit={(e) => void handleSubmitBodyStatus(e)}
          className="space-y-4 mb-5"
        >
          <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
            <div className="sm:col-span-3">
              <label className="block text-xs text-gray-400 mb-1.5">日期</label>
              <input
                type="date"
                value={statusDate}
                onChange={(e) => setStatusDate(e.target.value)}
                required
                className="w-full rounded-xl bg-[#090B0E] border border-white/10 px-3 py-2.5 text-sm text-white focus:outline-none focus:border-[#34D399]"
              />
            </div>

            <div className="sm:col-span-6">
              <label className="block text-xs text-gray-400 mb-1.5">
                精力评分（{energyLevel} / 5 · {ENERGY_LABELS[energyLevel]}）
              </label>
              <div className="flex items-center gap-1.5 rounded-xl bg-[#090B0E] border border-white/10 px-3 py-2">
                {([1, 2, 3, 4, 5] as EnergyLevel[]).map((level) => (
                  <button
                    key={level}
                    type="button"
                    onClick={() => setEnergyLevel(level)}
                    aria-label={`精力评分 ${level} 分`}
                    className={`flex-1 inline-flex items-center justify-center gap-1 rounded-lg py-1 text-xs font-medium transition cursor-pointer ${
                      level <= energyLevel
                        ? 'bg-[#34D399]/20 text-[#34D399]'
                        : 'text-gray-500 hover:text-gray-300'
                    }`}
                  >
                    <Star
                      className={`w-3.5 h-3.5 ${
                        level <= energyLevel ? 'fill-[#34D399]' : ''
                      }`}
                    />
                    {level}
                  </button>
                ))}
              </div>
            </div>

            <div className="sm:col-span-3">
              <label className="block text-xs text-gray-400 mb-1.5">
                睡眠时长（小时）
              </label>
              <input
                type="number"
                step="0.5"
                min="0"
                max="24"
                value={sleepHours}
                onChange={(e) => setSleepHours(e.target.value)}
                placeholder="例如 7.5"
                className="w-full rounded-xl bg-[#090B0E] border border-white/10 px-3 py-2.5 text-sm text-white placeholder-gray-500 focus:outline-none focus:border-[#34D399]"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs text-gray-400 mb-1.5">
              快捷状态标签（可多选）
            </label>
            <div className="flex flex-wrap gap-2">
              {MOOD_TAG_OPTIONS.map((tag) => {
                const active = selectedTags.includes(tag)
                return (
                  <button
                    key={tag}
                    type="button"
                    onClick={() => toggleMoodTag(tag)}
                    className={`rounded-full px-3 py-1.5 text-xs font-medium border transition cursor-pointer ${
                      active
                        ? 'bg-[#3B82F6]/20 text-[#3B82F6] border-[#3B82F6]/40'
                        : 'bg-[#090B0E] text-gray-400 border-white/10 hover:text-gray-200'
                    }`}
                  >
                    {tag}
                  </button>
                )
              })}
            </div>
          </div>

          <div className="flex flex-col sm:flex-row gap-3">
            <input
              type="text"
              value={statusNote}
              onChange={(e) => setStatusNote(e.target.value)}
              placeholder="补充备注（可选，例如：昨晚早睡精神很好）"
              className="flex-1 rounded-xl bg-[#090B0E] border border-white/10 px-3.5 py-2.5 text-sm text-white placeholder-gray-500 focus:outline-none focus:border-[#34D399]"
            />
            <button
              type="submit"
              className="rounded-xl bg-[#3B82F6] hover:bg-[#2563EB] text-white font-semibold px-5 py-2.5 text-sm transition cursor-pointer shrink-0"
            >
              记录状态
            </button>
          </div>
        </form>

        {statusFeedback && (
          <p className="mb-3 text-xs text-[#34D399]">{statusFeedback}</p>
        )}

        {sortedBodyStatuses.length === 0 ? (
          <div className="rounded-xl bg-[#090B0E] border border-dashed border-white/10 py-6 text-center text-xs text-gray-500">
            还没有身体状态记录，记下今天的精力和睡眠吧
          </div>
        ) : (
          <ul className="space-y-2">
            {sortedBodyStatuses.map((item) => (
              <li
                key={item.id}
                className="flex items-start justify-between gap-3 rounded-xl bg-[#090B0E] border border-white/5 px-4 py-3 hover:border-white/15 transition"
              >
                <div className="min-w-0 flex-1 space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2.5">
                    <span className="text-xs text-gray-400 tabular-nums">
                      {item.date}
                    </span>
                    <span className="inline-flex items-center gap-1 rounded-md bg-[#34D399]/15 px-2 py-0.5 text-xs font-medium text-[#34D399]">
                      <Star className="w-3 h-3 fill-[#34D399]" />
                      精力 {item.energyLevel}/5
                    </span>
                    {item.sleepHours !== undefined && (
                      <span className="text-xs text-gray-300 tabular-nums">
                        睡眠 {item.sleepHours} 小时
                      </span>
                    )}
                  </div>

                  {item.moodTags.length > 0 && (
                    <div className="flex flex-wrap gap-1.5">
                      {item.moodTags.map((tag) => (
                        <span
                          key={tag}
                          className="rounded-full bg-[#3B82F6]/15 px-2.5 py-0.5 text-[11px] text-[#3B82F6] border border-[#3B82F6]/25"
                        >
                          {tag}
                        </span>
                      ))}
                    </div>
                  )}

                  {item.note && (
                    <p className="text-xs text-gray-400">{item.note}</p>
                  )}
                </div>

                <button
                  type="button"
                  onClick={() =>
                    item.id !== undefined && void deleteBodyStatusLog(item.id)
                  }
                  aria-label={`删除身体状态记录：${item.date}`}
                  className="rounded-lg p-1.5 text-gray-500 hover:text-red-400 hover:bg-red-500/10 transition cursor-pointer"
                  title="删除"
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

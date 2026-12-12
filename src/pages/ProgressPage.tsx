import { useMemo, useState, type FormEvent } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import {
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { Calendar, PlusCircle, Scale, TrendingUp } from 'lucide-react'
import { db, upsertWeightLogByDate } from '../db/dailyfitDb'
import {
  formatShortDate,
  getDateDaysAgo,
  getLocalDateString,
} from '../utils/date'

type RangeOption = 7 | 30

interface ChartPoint {
  date: string
  shortDate: string
  weightKg: number
  note?: string
}

interface CustomTooltipProps {
  active?: boolean
  payload?: Array<{ payload: ChartPoint }>
}

function WeightChartTooltip({ active, payload }: CustomTooltipProps) {
  if (!active || !payload || payload.length === 0) {
    return null
  }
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

export function ProgressPage() {
  const today = getLocalDateString()
  const [rangeDays, setRangeDays] = useState<RangeOption>(7)
  const [dateInput, setDateInput] = useState(today)
  const [weightInput, setWeightInput] = useState('')
  const [noteInput, setNoteInput] = useState('')
  const [feedback, setFeedback] = useState<string | null>(null)

  const allWeightLogs = useLiveQuery(
    () => db.weightLogs.orderBy('date').toArray(),
    [],
  )

  const chartData = useMemo<ChartPoint[]>(() => {
    if (!allWeightLogs || allWeightLogs.length === 0) {
      return []
    }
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

  return (
    <div className="space-y-6">
      <div>
        <p className="text-xs uppercase tracking-wider text-gray-400">
          身体数据追踪
        </p>
        <h1 className="text-2xl font-bold tracking-tight text-white mt-1">
          体重趋势与记录
        </h1>
      </div>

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

        {chartData.length === 0 ? (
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
          <div className="h-[280px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart
                data={chartData}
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
    </div>
  )
}

import { useState, type FormEvent } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import {
  CheckCircle2,
  Circle,
  Droplets,
  Plus,
  RotateCcw,
  Scale,
  Trash2,
  TrendingDown,
  TrendingUp,
  ArrowRight,
  ListChecks,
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
import { getLocalDateString } from '../utils/date'

interface DashboardPageProps {
  onNavigateToProgress?: () => void
}

export function DashboardPage({ onNavigateToProgress }: DashboardPageProps) {
  const today = getLocalDateString()

  const profile = useLiveQuery(() => db.userProfile.orderBy('id').first(), [])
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

  const [newTaskTitle, setNewTaskTitle] = useState('')
  const [quickWeight, setQuickWeight] = useState('')
  const [showQuickWeightForm, setShowQuickWeightForm] = useState(false)
  const [weightMessage, setWeightMessage] = useState<string | null>(null)

  const waterTargetMl = profile?.dailyWaterTargetMl ?? 2000
  const totalWaterMl = (todayWaterLogs ?? []).reduce(
    (sum, log) => sum + log.amountMl,
    0,
  )
  const waterPercent = Math.min(
    100,
    Math.round((totalWaterMl / Math.max(waterTargetMl, 1)) * 100),
  )

  const tasks = todayTasks ?? []
  const completedTaskCount = tasks.filter((t) => t.completed).length

  const latestWeight = recentWeights?.[0]
  const previousWeight = recentWeights?.[1]
  const weightDelta =
    latestWeight && previousWeight
      ? Number((latestWeight.weightKg - previousWeight.weightKg).toFixed(1))
      : null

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

      {/* 顶部两张核心指标卡：饮水 + 体重摘要 */}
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

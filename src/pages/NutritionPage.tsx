import { useMemo, useState, type FormEvent } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import {
  ChevronLeft,
  ChevronRight,
  Coffee,
  Flame,
  Moon,
  Pencil,
  Plus,
  Star,
  Sun,
  Trash2,
  Utensils,
  X,
} from 'lucide-react'
import {
  addFavoriteFood,
  addFoodLog,
  db,
  deleteFavoriteFood,
  deleteFoodLog,
  updateFoodLog,
} from '../db/dailyfitDb'
import type { FavoriteFood, FoodLog, MealType } from '../types/dailyfit'
import { getLocalDateString, shiftDateString } from '../utils/date'

interface MealMeta {
  type: MealType
  label: string
  icon: typeof Sun
  accentClass: string
}

const MEAL_SECTIONS: MealMeta[] = [
  {
    type: 'breakfast',
    label: '早餐',
    icon: Coffee,
    accentClass: 'text-[#34D399] bg-[#34D399]/15 border-[#34D399]/30',
  },
  {
    type: 'lunch',
    label: '午餐',
    icon: Sun,
    accentClass: 'text-[#3B82F6] bg-[#3B82F6]/15 border-[#3B82F6]/30',
  },
  {
    type: 'dinner',
    label: '晚餐',
    icon: Moon,
    accentClass: 'text-[#34D399] bg-[#34D399]/15 border-[#34D399]/30',
  },
  {
    type: 'snack',
    label: '加餐',
    icon: Utensils,
    accentClass: 'text-[#3B82F6] bg-[#3B82F6]/15 border-[#3B82F6]/30',
  },
]

const SOURCE_LABELS: Record<FoodLog['source'], string> = {
  manual: '手动',
  ai_confirmed: 'AI 确认',
  ai_estimated: 'AI 估算',
}

interface FoodFormState {
  mealType: MealType
  name: string
  calories: string
  proteinG: string
  fatG: string
  carbsG: string
  saveToFavorites: boolean
  unitLabel: string
}

function createInitialForm(mealType: MealType = 'breakfast'): FoodFormState {
  return {
    mealType,
    name: '',
    calories: '',
    proteinG: '',
    fatG: '',
    carbsG: '',
    saveToFavorites: false,
    unitLabel: '',
  }
}

function parseNonNegative(value: string): number {
  const num = Number.parseFloat(value)
  if (Number.isNaN(num) || num < 0) return 0
  return Number(num.toFixed(1))
}

export function NutritionPage() {
  const today = getLocalDateString()
  const [selectedDate, setSelectedDate] = useState(today)
  const [quickMealType, setQuickMealType] = useState<MealType>('breakfast')
  const [toast, setToast] = useState<string | null>(null)

  const [isModalOpen, setIsModalOpen] = useState(false)
  const [editingFood, setEditingFood] = useState<FoodLog | null>(null)
  const [form, setForm] = useState<FoodFormState>(createInitialForm())

  const profile = useLiveQuery(() => db.userProfile.orderBy('id').first(), [])
  const dayFoodLogs = useLiveQuery(
    () => db.foodLogs.where('date').equals(selectedDate).sortBy('createdAt'),
    [selectedDate],
  )
  const favoriteFoods = useLiveQuery(
    () => db.favoriteFoods.orderBy('createdAt').toArray(),
    [],
  )

  const totals = useMemo(() => {
    const logs = dayFoodLogs ?? []
    return logs.reduce(
      (acc, item) => ({
        calories: acc.calories + item.calories,
        proteinG: Number((acc.proteinG + item.proteinG).toFixed(1)),
        fatG: Number((acc.fatG + item.fatG).toFixed(1)),
        carbsG: Number((acc.carbsG + item.carbsG).toFixed(1)),
      }),
      { calories: 0, proteinG: 0, fatG: 0, carbsG: 0 },
    )
  }, [dayFoodLogs])

  const logsByMeal = useMemo(() => {
    const grouped: Record<MealType, FoodLog[]> = {
      breakfast: [],
      lunch: [],
      dinner: [],
      snack: [],
    }
    for (const item of dayFoodLogs ?? []) {
      grouped[item.mealType].push(item)
    }
    return grouped
  }, [dayFoodLogs])

  const calorieTarget = profile?.dailyCalorieTarget ?? 2000
  const proteinTarget = profile?.dailyProteinTargetG ?? 130
  const fatTarget = profile?.dailyFatTargetG ?? 65
  const carbsTarget = profile?.dailyCarbsTargetG ?? 225

  const caloriePercent = Math.min(
    100,
    Math.round((totals.calories / Math.max(calorieTarget, 1)) * 100),
  )

  function showToast(message: string) {
    setToast(message)
    window.setTimeout(() => {
      setToast((current) => (current === message ? null : current))
    }, 2500)
  }

  function openAddModal(mealType: MealType = 'breakfast') {
    setEditingFood(null)
    setForm(createInitialForm(mealType))
    setIsModalOpen(true)
  }

  function openEditModal(food: FoodLog) {
    setEditingFood(food)
    setForm({
      mealType: food.mealType,
      name: food.name,
      calories: String(food.calories),
      proteinG: String(food.proteinG),
      fatG: String(food.fatG),
      carbsG: String(food.carbsG),
      saveToFavorites: false,
      unitLabel: '',
    })
    setIsModalOpen(true)
  }

  function closeModal() {
    setIsModalOpen(false)
    setEditingFood(null)
  }

  async function handleQuickAddFavorite(food: FavoriteFood) {
    await addFoodLog({
      date: selectedDate,
      mealType: quickMealType,
      name: food.name,
      calories: food.defaultCalories,
      proteinG: food.proteinG,
      fatG: food.fatG,
      carbsG: food.carbsG,
      source: 'manual',
    })
    const mealLabel =
      MEAL_SECTIONS.find((m) => m.type === quickMealType)?.label ?? '餐次'
    showToast(`已将「${food.name}」加入 ${selectedDate} ${mealLabel}`)
  }

  async function handleDeleteFavorite(id: number | undefined, name: string) {
    if (id === undefined) return
    await deleteFavoriteFood(id)
    showToast(`已从常用食物移除「${name}」`)
  }

  async function handleDeleteFoodLog(food: FoodLog) {
    if (food.id === undefined) return
    await deleteFoodLog(food.id)
    showToast(`已删除「${food.name}」`)
  }

  async function handleSubmitForm(e: FormEvent) {
    e.preventDefault()
    const trimmedName = form.name.trim()
    if (!trimmedName) return

    const calories = Math.round(parseNonNegative(form.calories))
    const proteinG = parseNonNegative(form.proteinG)
    const fatG = parseNonNegative(form.fatG)
    const carbsG = parseNonNegative(form.carbsG)

    if (editingFood?.id !== undefined) {
      await updateFoodLog(editingFood.id, {
        mealType: form.mealType,
        name: trimmedName,
        calories,
        proteinG,
        fatG,
        carbsG,
      })
      showToast(`已更新「${trimmedName}」`)
    } else {
      await addFoodLog({
        date: selectedDate,
        mealType: form.mealType,
        name: trimmedName,
        calories,
        proteinG,
        fatG,
        carbsG,
        source: 'manual',
      })

      if (form.saveToFavorites) {
        await addFavoriteFood({
          name: trimmedName,
          defaultCalories: calories,
          proteinG,
          fatG,
          carbsG,
          unitLabel: form.unitLabel,
        })
      }
      showToast(
        form.saveToFavorites
          ? `已记录「${trimmedName}」并保存到常用食物`
          : `已记录「${trimmedName}」`,
      )
    }

    closeModal()
  }

  return (
    <div className="space-y-6">
      {/* 顶部标题、日期切换与添加按钮 */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <p className="text-xs uppercase tracking-wider text-gray-400">
            饮食与热量记录
          </p>
          <h1 className="text-2xl font-bold tracking-tight text-white mt-1">
            营养管理
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="inline-flex items-center rounded-xl bg-[#14181F] border border-white/10 p-1">
            <button
              type="button"
              onClick={() => setSelectedDate((d) => shiftDateString(d, -1))}
              aria-label="前一天"
              className="rounded-lg p-1.5 text-gray-300 hover:bg-white/10 hover:text-white transition cursor-pointer"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => setSelectedDate(today)}
              className="px-3 py-1 text-xs font-medium text-white tabular-nums hover:text-[#34D399] transition cursor-pointer"
              title="回到今天"
            >
              {selectedDate}
              {selectedDate === today && (
                <span className="ml-1.5 text-[#34D399]">今天</span>
              )}
            </button>
            <button
              type="button"
              onClick={() => setSelectedDate((d) => shiftDateString(d, 1))}
              aria-label="后一天"
              className="rounded-lg p-1.5 text-gray-300 hover:bg-white/10 hover:text-white transition cursor-pointer"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>

          <button
            type="button"
            onClick={() => openAddModal('breakfast')}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#34D399] hover:bg-[#10B981] text-[#090B0E] font-semibold px-4 py-2 text-sm transition cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            添加食物
          </button>
        </div>
      </div>

      {toast && (
        <div className="rounded-xl bg-[#34D399]/15 border border-[#34D399]/35 px-4 py-2.5 text-xs font-medium text-[#34D399]">
          {toast}
        </div>
      )}

      {/* 当日热量与三大营养素总计卡片 */}
      <section className="rounded-2xl bg-[#14181F] border border-white/10 p-6">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#34D399]/15 text-[#34D399] border border-[#34D399]/30">
              <Flame className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-semibold text-white">当日摄入总计</h2>
              <p className="text-xs text-gray-400">
                目标 {calorieTarget} kcal
              </p>
            </div>
          </div>
          <div className="text-right">
            <span className="text-3xl font-bold text-white tabular-nums">
              {totals.calories}
            </span>
            <span className="text-sm text-gray-400 ml-1">
              / {calorieTarget} kcal
            </span>
          </div>
        </div>

        <div className="h-2.5 w-full rounded-full bg-[#090B0E] overflow-hidden border border-white/5 mb-5">
          <div
            className="h-full rounded-full bg-gradient-to-r from-[#34D399] to-[#3B82F6] transition-all duration-300"
            style={{ width: `${caloriePercent}%` }}
          />
        </div>

        <div className="grid grid-cols-3 gap-3">
          <div className="rounded-xl bg-[#090B0E] border border-white/5 p-3.5">
            <p className="text-xs text-gray-400">蛋白质</p>
            <p className="text-lg font-bold text-[#34D399] tabular-nums mt-1">
              {totals.proteinG}
              <span className="text-xs font-normal text-gray-500 ml-1">
                / {proteinTarget}g
              </span>
            </p>
          </div>
          <div className="rounded-xl bg-[#090B0E] border border-white/5 p-3.5">
            <p className="text-xs text-gray-400">脂肪</p>
            <p className="text-lg font-bold text-[#3B82F6] tabular-nums mt-1">
              {totals.fatG}
              <span className="text-xs font-normal text-gray-500 ml-1">
                / {fatTarget}g
              </span>
            </p>
          </div>
          <div className="rounded-xl bg-[#090B0E] border border-white/5 p-3.5">
            <p className="text-xs text-gray-400">碳水</p>
            <p className="text-lg font-bold text-white tabular-nums mt-1">
              {totals.carbsG}
              <span className="text-xs font-normal text-gray-500 ml-1">
                / {carbsTarget}g
              </span>
            </p>
          </div>
        </div>
      </section>

      {/* 常用食物收藏快捷栏 */}
      <section className="rounded-2xl bg-[#14181F] border border-white/10 p-5">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-3.5">
          <div className="flex items-center gap-2">
            <Star className="w-4 h-4 text-[#34D399]" />
            <h2 className="text-sm font-semibold text-white">常用食物收藏</h2>
            <span className="text-xs text-gray-500">点击一键加入指定餐次</span>
          </div>

          <div className="inline-flex items-center gap-1 rounded-xl bg-[#090B0E] p-1 border border-white/10">
            {MEAL_SECTIONS.map((meal) => (
              <button
                key={meal.type}
                type="button"
                onClick={() => setQuickMealType(meal.type)}
                className={`rounded-lg px-2.5 py-1 text-xs font-medium transition cursor-pointer ${
                  quickMealType === meal.type
                    ? 'bg-[#3B82F6]/20 text-[#3B82F6] border border-[#3B82F6]/35'
                    : 'text-gray-400 hover:text-gray-200 border border-transparent'
                }`}
              >
                {meal.label}
              </button>
            ))}
          </div>
        </div>

        {!favoriteFoods || favoriteFoods.length === 0 ? (
          <p className="text-xs text-gray-500 py-2">
            暂无常用食物，可在「+ 添加食物」时勾选“同时保存到常用食物”。
          </p>
        ) : (
          <div className="flex flex-wrap gap-2">
            {favoriteFoods.map((food) => (
              <div
                key={food.id}
                className="inline-flex items-center rounded-xl bg-[#090B0E] border border-white/10 hover:border-[#34D399]/40 transition overflow-hidden"
              >
                <button
                  type="button"
                  onClick={() => void handleQuickAddFavorite(food)}
                  className="flex items-center gap-2 px-3 py-2 text-left cursor-pointer hover:bg-white/5 transition"
                >
                  <span className="text-xs font-medium text-gray-200">
                    {food.name}
                  </span>
                  {food.unitLabel && (
                    <span className="text-[11px] text-gray-500">
                      {food.unitLabel}
                    </span>
                  )}
                  <span className="text-xs font-semibold text-[#34D399] tabular-nums">
                    {food.defaultCalories} kcal
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => void handleDeleteFavorite(food.id, food.name)}
                  aria-label={`删除收藏：${food.name}`}
                  className="px-2 py-2 text-gray-500 hover:text-red-400 hover:bg-red-500/10 border-l border-white/10 transition cursor-pointer"
                  title="删除收藏"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* 四餐分区卡片 */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
        {MEAL_SECTIONS.map((meal) => {
          const Icon = meal.icon
          const items = logsByMeal[meal.type]
          const mealCalories = items.reduce((sum, i) => sum + i.calories, 0)

          return (
            <section
              key={meal.type}
              className="rounded-2xl bg-[#14181F] border border-white/10 p-5 flex flex-col"
            >
              <div className="flex items-center justify-between mb-4">
                <div className="flex items-center gap-2.5">
                  <div
                    className={`flex h-9 w-9 items-center justify-center rounded-xl border ${meal.accentClass}`}
                  >
                    <Icon className="w-4 h-4" />
                  </div>
                  <div>
                    <h3 className="text-base font-semibold text-white">
                      {meal.label}
                    </h3>
                    <p className="text-xs text-gray-400 tabular-nums">
                      {mealCalories} kcal
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => openAddModal(meal.type)}
                  aria-label={`添加到${meal.label}`}
                  className="inline-flex items-center gap-1 rounded-lg bg-white/5 hover:bg-white/10 text-gray-200 border border-white/10 px-2.5 py-1.5 text-xs font-medium transition cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  添加
                </button>
              </div>

              {items.length === 0 ? (
                <div className="flex-1 flex items-center justify-center rounded-xl bg-[#090B0E] border border-dashed border-white/10 py-6 text-xs text-gray-500">
                  暂无{meal.label}记录
                </div>
              ) : (
                <ul className="space-y-2">
                  {items.map((item) => (
                    <li
                      key={item.id}
                      className="flex items-center justify-between gap-2 rounded-xl bg-[#090B0E] border border-white/5 px-3.5 py-2.5 hover:border-white/15 transition"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2">
                          <span className="text-sm font-medium text-gray-100 truncate">
                            {item.name}
                          </span>
                          <span className="shrink-0 rounded bg-white/5 px-1.5 py-0.5 text-[10px] text-gray-400">
                            {SOURCE_LABELS[item.source]}
                          </span>
                        </div>
                        <p className="text-[11px] text-gray-500 mt-0.5 tabular-nums">
                          蛋白 {item.proteinG}g · 脂肪 {item.fatG}g · 碳水{' '}
                          {item.carbsG}g
                        </p>
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        <span className="text-sm font-semibold text-[#34D399] tabular-nums mr-1">
                          {item.calories} kcal
                        </span>
                        <button
                          type="button"
                          onClick={() => openEditModal(item)}
                          aria-label={`编辑：${item.name}`}
                          className="rounded-lg p-1.5 text-gray-400 hover:text-[#3B82F6] hover:bg-[#3B82F6]/10 transition cursor-pointer"
                          title="编辑"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleDeleteFoodLog(item)}
                          aria-label={`删除：${item.name}`}
                          className="rounded-lg p-1.5 text-gray-400 hover:text-red-400 hover:bg-red-500/10 transition cursor-pointer"
                          title="删除"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          )
        })}
      </div>

      {/* 添加 / 编辑食物弹窗 */}
      {isModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4"
          role="dialog"
          aria-modal="true"
          aria-label={editingFood ? '编辑食物记录' : '添加食物记录'}
        >
          <div className="w-full max-w-md rounded-2xl bg-[#14181F] border border-white/15 p-6 shadow-2xl">
            <div className="flex items-center justify-between mb-5">
              <div>
                <h2 className="text-lg font-bold text-white">
                  {editingFood ? '编辑食物记录' : '添加食物'}
                </h2>
                <p className="text-xs text-gray-400 mt-0.5">
                  记录日期：{editingFood ? editingFood.date : selectedDate}
                </p>
              </div>
              <button
                type="button"
                onClick={closeModal}
                aria-label="关闭弹窗"
                className="rounded-lg p-1.5 text-gray-400 hover:text-white hover:bg-white/10 transition cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form
              onSubmit={(e) => void handleSubmitForm(e)}
              className="space-y-4"
            >
              <div>
                <label className="block text-xs text-gray-400 mb-1.5">
                  选择餐次
                </label>
                <div className="grid grid-cols-4 gap-2">
                  {MEAL_SECTIONS.map((meal) => (
                    <button
                      key={meal.type}
                      type="button"
                      onClick={() =>
                        setForm((prev) => ({ ...prev, mealType: meal.type }))
                      }
                      className={`rounded-xl py-2 text-xs font-medium border transition cursor-pointer ${
                        form.mealType === meal.type
                          ? 'bg-[#34D399]/20 text-[#34D399] border-[#34D399]/40'
                          : 'bg-[#090B0E] text-gray-400 border-white/10 hover:text-gray-200'
                      }`}
                    >
                      {meal.label}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-xs text-gray-400 mb-1.5">
                  食物名称
                </label>
                <input
                  type="text"
                  required
                  value={form.name}
                  onChange={(e) =>
                    setForm((prev) => ({ ...prev, name: e.target.value }))
                  }
                  placeholder="例如：燕麦牛奶粥"
                  className="w-full rounded-xl bg-[#090B0E] border border-white/10 px-3.5 py-2.5 text-sm text-white placeholder-gray-500 focus:outline-none focus:border-[#34D399]"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs text-gray-400 mb-1.5">
                    热量（kcal）
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="1"
                    required
                    value={form.calories}
                    onChange={(e) =>
                      setForm((prev) => ({ ...prev, calories: e.target.value }))
                    }
                    placeholder="例如 280"
                    className="w-full rounded-xl bg-[#090B0E] border border-white/10 px-3.5 py-2.5 text-sm text-white placeholder-gray-500 focus:outline-none focus:border-[#34D399]"
                  />
                </div>
                <div>
                  <label className="block text-xs text-gray-400 mb-1.5">
                    蛋白质（g）
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="0.1"
                    value={form.proteinG}
                    onChange={(e) =>
                      setForm((prev) => ({ ...prev, proteinG: e.target.value }))
                    }
                    placeholder="0"
                    className="w-full rounded-xl bg-[#090B0E] border border-white/10 px-3.5 py-2.5 text-sm text-white placeholder-gray-500 focus:outline-none focus:border-[#34D399]"
                  />
                </div>
                <div>
                  <label className="block text-xs text-gray-400 mb-1.5">
                    脂肪（g）
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="0.1"
                    value={form.fatG}
                    onChange={(e) =>
                      setForm((prev) => ({ ...prev, fatG: e.target.value }))
                    }
                    placeholder="0"
                    className="w-full rounded-xl bg-[#090B0E] border border-white/10 px-3.5 py-2.5 text-sm text-white placeholder-gray-500 focus:outline-none focus:border-[#34D399]"
                  />
                </div>
                <div>
                  <label className="block text-xs text-gray-400 mb-1.5">
                    碳水（g）
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="0.1"
                    value={form.carbsG}
                    onChange={(e) =>
                      setForm((prev) => ({ ...prev, carbsG: e.target.value }))
                    }
                    placeholder="0"
                    className="w-full rounded-xl bg-[#090B0E] border border-white/10 px-3.5 py-2.5 text-sm text-white placeholder-gray-500 focus:outline-none focus:border-[#34D399]"
                  />
                </div>
              </div>

              {!editingFood && (
                <div className="space-y-2.5 rounded-xl bg-[#090B0E] border border-white/5 p-3.5">
                  <label className="flex items-center gap-2.5 text-xs text-gray-200 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={form.saveToFavorites}
                      onChange={(e) =>
                        setForm((prev) => ({
                          ...prev,
                          saveToFavorites: e.target.checked,
                        }))
                      }
                      className="h-4 w-4 accent-[#34D399] rounded cursor-pointer"
                    />
                    同时保存到常用食物
                  </label>

                  {form.saveToFavorites && (
                    <input
                      type="text"
                      value={form.unitLabel}
                      onChange={(e) =>
                        setForm((prev) => ({
                          ...prev,
                          unitLabel: e.target.value,
                        }))
                      }
                      placeholder="份量说明（可选，例如 1 碗 / 100g）"
                      className="w-full rounded-lg bg-[#14181F] border border-white/10 px-3 py-2 text-xs text-white placeholder-gray-500 focus:outline-none focus:border-[#34D399]"
                    />
                  )}
                </div>
              )}

              <div className="flex items-center justify-end gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={closeModal}
                  className="rounded-xl bg-white/5 hover:bg-white/10 text-gray-300 px-4 py-2 text-sm transition cursor-pointer"
                >
                  取消
                </button>
                <button
                  type="submit"
                  className="rounded-xl bg-[#34D399] hover:bg-[#10B981] text-[#090B0E] font-semibold px-5 py-2 text-sm transition cursor-pointer"
                >
                  {editingFood ? '保存修改' : '确认添加'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  )
}

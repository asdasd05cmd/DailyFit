import { useState } from 'react'
import {
  CheckCircle2,
  Dumbbell,
  Pencil,
  RefreshCw,
  Sparkles,
  Trash2,
  Utensils,
} from 'lucide-react'
import {
  addActivityLog,
  addFoodLog,
  deleteFoodLog,
  updateActivityLog,
  updateChatMessage,
  updateFoodLog,
} from '../db/dailyfitDb'
import type {
  AiActivityRecordProposal,
  AiFoodRecordProposal,
  AiRecordProposal,
  ChatMessage,
  FoodRecordDraftItem,
  MealType,
} from '../types/dailyfit'
import { getLocalDateString } from '../utils/date'

const MEAL_OPTIONS: Array<{ value: MealType; label: string }> = [
  { value: 'breakfast', label: '早餐' },
  { value: 'lunch', label: '午餐' },
  { value: 'dinner', label: '晚餐' },
  { value: 'snack', label: '加餐' },
]

function parseNumber(value: string, decimals: number = 1): number {
  const num = Number.parseFloat(value)
  if (!Number.isFinite(num) || num < 0) return 0
  return decimals === 0 ? Math.round(num) : Number(num.toFixed(decimals))
}

interface AiRecordCardProps {
  message: ChatMessage
  onReanalyze: (proposal: AiRecordProposal) => void
}

export function AiRecordCard({ message, onReanalyze }: AiRecordCardProps) {
  const initialProposal = message.proposal
  if (!initialProposal) return null

  const isSavedInitial = message.savedStatus === 'saved'
  const [draft, setDraft] = useState<AiRecordProposal>(initialProposal)
  const [isEditing, setIsEditing] = useState(!isSavedInitial)
  const [isSaving, setIsSaving] = useState(false)

  const isSaved = message.savedStatus === 'saved'

  function updateFoodMeal(mealType: MealType) {
    if (draft.kind !== 'food') return
    setDraft({ ...draft, mealType })
  }

  function updateFoodItem(
    index: number,
    field: keyof FoodRecordDraftItem,
    rawValue: string,
  ) {
    if (draft.kind !== 'food') return
    const nextItems = draft.items.map((item, i) => {
      if (i !== index) return item
      if (field === 'name' || field === 'portionDesc') {
        return { ...item, [field]: rawValue }
      }
      return {
        ...item,
        [field]: parseNumber(rawValue, field === 'calories' ? 0 : 1),
      }
    })
    setDraft({ ...draft, items: nextItems })
  }

  function removeFoodItem(index: number) {
    if (draft.kind !== 'food' || draft.items.length <= 1) return
    setDraft({
      ...draft,
      items: draft.items.filter((_, i) => i !== index),
    })
  }

  function updateActivityField(
    field: keyof AiActivityRecordProposal,
    rawValue: string,
  ) {
    if (draft.kind !== 'activity') return
    if (field === 'typeName' || field === 'note') {
      setDraft({ ...draft, [field]: rawValue })
      return
    }
    if (field === 'durationMin') {
      setDraft({ ...draft, durationMin: parseNumber(rawValue, 0) })
      return
    }
    if (field === 'caloriesBurned') {
      const val = parseNumber(rawValue, 0)
      setDraft({ ...draft, caloriesBurned: val > 0 ? val : undefined })
    }
  }

  async function handleConfirmSave() {
    if (isSaving || message.id === undefined) return
    setIsSaving(true)
    const today = getLocalDateString()

    try {
      if (draft.kind === 'food') {
        const cleanItems = draft.items
          .map((item) => ({
            ...item,
            name: item.name.trim() || '未命名食物',
          }))
          .filter((item) => item.name.length > 0)

        const normalizedDraft: AiFoodRecordProposal = {
          ...draft,
          items: cleanItems,
        }

        const existingIds = message.savedIds ?? []
        const nextIds: number[] = []

        // 若此前已保存过，先逐条更新已有记录，多余的删除、新增的插入
        for (let i = 0; i < cleanItems.length; i++) {
          const item = cleanItems[i]
          const existingId = existingIds[i]
          if (existingId !== undefined) {
            await updateFoodLog(existingId, {
              mealType: normalizedDraft.mealType,
              name: item.name,
              calories: item.calories,
              proteinG: item.proteinG,
              fatG: item.fatG,
              carbsG: item.carbsG,
            })
            nextIds.push(existingId)
          } else {
            const newId = await addFoodLog({
              date: today,
              mealType: normalizedDraft.mealType,
              name: item.name,
              calories: item.calories,
              proteinG: item.proteinG,
              fatG: item.fatG,
              carbsG: item.carbsG,
              source: 'ai_confirmed',
            })
            if (newId !== undefined) nextIds.push(newId)
          }
        }

        for (let i = cleanItems.length; i < existingIds.length; i++) {
          await deleteFoodLog(existingIds[i])
        }

        await updateChatMessage(message.id, {
          proposal: normalizedDraft,
          savedStatus: 'saved',
          savedIds: nextIds,
        })
        setDraft(normalizedDraft)
        setIsEditing(false)
      } else {
        const normalizedDraft: AiActivityRecordProposal = {
          ...draft,
          typeName: draft.typeName.trim() || '日常运动',
          durationMin: Math.max(1, draft.durationMin),
        }

        const existingId = message.savedIds?.[0]
        const nextIds: number[] = []

        if (existingId !== undefined) {
          await updateActivityLog(existingId, {
            typeName: normalizedDraft.typeName,
            durationMin: normalizedDraft.durationMin,
            caloriesBurned: normalizedDraft.caloriesBurned,
            note: normalizedDraft.note?.trim() || undefined,
          })
          nextIds.push(existingId)
        } else {
          const newId = await addActivityLog({
            date: today,
            typeName: normalizedDraft.typeName,
            durationMin: normalizedDraft.durationMin,
            caloriesBurned: normalizedDraft.caloriesBurned,
            note: normalizedDraft.note?.trim() || undefined,
          })
          if (newId !== undefined) nextIds.push(newId)
        }

        await updateChatMessage(message.id, {
          proposal: normalizedDraft,
          savedStatus: 'saved',
          savedIds: nextIds,
        })
        setDraft(normalizedDraft)
        setIsEditing(false)
      }
    } finally {
      setIsSaving(false)
    }
  }

  const totalFoodCalories =
    draft.kind === 'food'
      ? draft.items.reduce((sum, item) => sum + item.calories, 0)
      : 0

  const mealLabel =
    draft.kind === 'food'
      ? (MEAL_OPTIONS.find((m) => m.value === draft.mealType)?.label ?? '午餐')
      : ''

  return (
    <div className="mt-2.5 rounded-2xl bg-[#14181F] border border-[#34D399]/30 p-4 space-y-3.5 shadow-lg">
      {/* 卡片头部状态栏 */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-[#34D399]/15 text-[#34D399]">
            {draft.kind === 'food' ? (
              <Utensils className="w-3.5 h-3.5" />
            ) : (
              <Dumbbell className="w-3.5 h-3.5" />
            )}
          </div>
          <span className="text-xs font-semibold text-white">
            {draft.kind === 'food' ? '饮食记录卡片' : '运动记录卡片'}
          </span>
        </div>

        {isSaved && !isEditing ? (
          <span className="inline-flex items-center gap-1 rounded-full bg-[#34D399]/15 px-2.5 py-0.5 text-[11px] font-medium text-[#34D399] border border-[#34D399]/35">
            <CheckCircle2 className="w-3 h-3" />
            已保存
          </span>
        ) : (
          <span className="inline-flex items-center gap-1 rounded-full bg-[#3B82F6]/15 px-2.5 py-0.5 text-[11px] font-medium text-[#3B82F6] border border-[#3B82F6]/30">
            <Sparkles className="w-3 h-3" />
            AI 估算值 · 确认后保存
          </span>
        )}
      </div>

      {/* 食物记录内容 */}
      {draft.kind === 'food' ? (
        isEditing ? (
          <div className="space-y-3">
            {/* 餐次切换 */}
            <div className="grid grid-cols-4 gap-1.5">
              {MEAL_OPTIONS.map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => updateFoodMeal(opt.value)}
                  className={`rounded-lg py-1.5 text-xs font-medium border transition cursor-pointer ${
                    draft.mealType === opt.value
                      ? 'bg-[#34D399]/20 text-[#34D399] border-[#34D399]/40'
                      : 'bg-[#090B0E] text-gray-400 border-white/10 hover:text-gray-200'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>

            {/* 食物条目可编辑列表 */}
            <div className="space-y-2.5">
              {draft.items.map((item, idx) => (
                <div
                  key={idx}
                  className="rounded-xl bg-[#090B0E] border border-white/10 p-3 space-y-2"
                >
                  <div className="flex items-center gap-2">
                    <input
                      type="text"
                      value={item.name}
                      onChange={(e) =>
                        updateFoodItem(idx, 'name', e.target.value)
                      }
                      aria-label={`食物名称 ${idx + 1}`}
                      className="flex-1 rounded-lg bg-[#14181F] border border-white/10 px-2.5 py-1.5 text-xs font-medium text-white focus:outline-none focus:border-[#34D399]"
                    />
                    {item.portionDesc && (
                      <span className="text-[11px] text-gray-400 shrink-0">
                        {item.portionDesc}
                      </span>
                    )}
                    {draft.items.length > 1 && (
                      <button
                        type="button"
                        onClick={() => removeFoodItem(idx)}
                        aria-label={`移除 ${item.name}`}
                        className="rounded-lg p-1 text-gray-500 hover:text-red-400 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>

                  <div className="grid grid-cols-4 gap-2">
                    <div>
                      <label className="block text-[10px] text-gray-500 mb-0.5">
                        热量(kcal)
                      </label>
                      <input
                        type="number"
                        min="0"
                        value={item.calories}
                        onChange={(e) =>
                          updateFoodItem(idx, 'calories', e.target.value)
                        }
                        aria-label={`${item.name} 热量`}
                        className="w-full rounded-lg bg-[#14181F] border border-white/10 px-2 py-1 text-xs text-[#34D399] font-semibold focus:outline-none focus:border-[#34D399]"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] text-gray-500 mb-0.5">
                        蛋白(g)
                      </label>
                      <input
                        type="number"
                        min="0"
                        step="0.1"
                        value={item.proteinG}
                        onChange={(e) =>
                          updateFoodItem(idx, 'proteinG', e.target.value)
                        }
                        aria-label={`${item.name} 蛋白质`}
                        className="w-full rounded-lg bg-[#14181F] border border-white/10 px-2 py-1 text-xs text-white focus:outline-none focus:border-[#34D399]"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] text-gray-500 mb-0.5">
                        脂肪(g)
                      </label>
                      <input
                        type="number"
                        min="0"
                        step="0.1"
                        value={item.fatG}
                        onChange={(e) =>
                          updateFoodItem(idx, 'fatG', e.target.value)
                        }
                        aria-label={`${item.name} 脂肪`}
                        className="w-full rounded-lg bg-[#14181F] border border-white/10 px-2 py-1 text-xs text-white focus:outline-none focus:border-[#34D399]"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] text-gray-500 mb-0.5">
                        碳水(g)
                      </label>
                      <input
                        type="number"
                        min="0"
                        step="0.1"
                        value={item.carbsG}
                        onChange={(e) =>
                          updateFoodItem(idx, 'carbsG', e.target.value)
                        }
                        aria-label={`${item.name} 碳水`}
                        className="w-full rounded-lg bg-[#14181F] border border-white/10 px-2 py-1 text-xs text-white focus:outline-none focus:border-[#34D399]"
                      />
                    </div>
                  </div>
                </div>
              ))}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="text-gray-400">
                {draft.confidenceNote ?? '数值均为 AI 估算，可自由微调后保存'}
              </span>
              <span className="font-semibold text-[#34D399] tabular-nums">
                合计 {totalFoodCalories} kcal
              </span>
            </div>
          </div>
        ) : (
          <div className="rounded-xl bg-[#090B0E] border border-white/5 p-3 space-y-1.5 text-xs">
            <div className="flex items-center justify-between text-gray-400">
              <span>已保存至「{mealLabel}」</span>
              <span className="font-semibold text-[#34D399] tabular-nums">
                合计 {totalFoodCalories} kcal
              </span>
            </div>
            <ul className="space-y-1 text-gray-200">
              {draft.items.map((item, idx) => (
                <li key={idx} className="flex items-center justify-between">
                  <span>{item.name}</span>
                  <span className="text-gray-400 tabular-nums">
                    {item.calories} kcal · 蛋白 {item.proteinG}g
                  </span>
                </li>
              ))}
            </ul>
          </div>
        )
      ) : isEditing ? (
        /* 运动记录编辑态 */
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 rounded-xl bg-[#090B0E] border border-white/10 p-3">
          <div>
            <label className="block text-[10px] text-gray-500 mb-0.5">
              运动项目
            </label>
            <input
              type="text"
              value={draft.typeName}
              onChange={(e) => updateActivityField('typeName', e.target.value)}
              className="w-full rounded-lg bg-[#14181F] border border-white/10 px-2.5 py-1.5 text-xs text-white focus:outline-none focus:border-[#34D399]"
            />
          </div>
          <div>
            <label className="block text-[10px] text-gray-500 mb-0.5">
              时长（分钟）
            </label>
            <input
              type="number"
              min="1"
              value={draft.durationMin}
              onChange={(e) =>
                updateActivityField('durationMin', e.target.value)
              }
              className="w-full rounded-lg bg-[#14181F] border border-white/10 px-2.5 py-1.5 text-xs text-[#34D399] font-semibold focus:outline-none focus:border-[#34D399]"
            />
          </div>
          <div>
            <label className="block text-[10px] text-gray-500 mb-0.5">
              消耗（kcal）
            </label>
            <input
              type="number"
              min="0"
              value={draft.caloriesBurned ?? ''}
              onChange={(e) =>
                updateActivityField('caloriesBurned', e.target.value)
              }
              placeholder="可选"
              className="w-full rounded-lg bg-[#14181F] border border-white/10 px-2.5 py-1.5 text-xs text-white focus:outline-none focus:border-[#34D399]"
            />
          </div>
        </div>
      ) : (
        <div className="rounded-xl bg-[#090B0E] border border-white/5 p-3 flex items-center justify-between text-xs">
          <span className="text-gray-200 font-medium">{draft.typeName}</span>
          <span className="text-[#34D399] font-semibold tabular-nums">
            {draft.durationMin} 分钟
            {draft.caloriesBurned ? ` · ${draft.caloriesBurned} kcal` : ''}
          </span>
        </div>
      )}

      {/* 底部操作按钮 */}
      <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
        <button
          type="button"
          onClick={() => onReanalyze(draft)}
          className="inline-flex items-center gap-1 rounded-xl bg-white/5 hover:bg-white/10 text-gray-300 border border-white/10 px-3 py-1.5 text-xs font-medium transition cursor-pointer"
        >
          <RefreshCw className="w-3.5 h-3.5" />
          让 AI 重新分析
        </button>

        {isSaved && !isEditing ? (
          <button
            type="button"
            onClick={() => setIsEditing(true)}
            className="inline-flex items-center gap-1 rounded-xl bg-[#3B82F6]/15 hover:bg-[#3B82F6]/25 text-[#3B82F6] border border-[#3B82F6]/30 px-3.5 py-1.5 text-xs font-semibold transition cursor-pointer"
          >
            <Pencil className="w-3.5 h-3.5" />
            修改
          </button>
        ) : (
          <button
            type="button"
            onClick={() => void handleConfirmSave()}
            disabled={isSaving}
            className="inline-flex items-center gap-1 rounded-xl bg-[#34D399] hover:bg-[#10B981] disabled:opacity-50 text-[#090B0E] font-semibold px-4 py-1.5 text-xs transition cursor-pointer"
          >
            <CheckCircle2 className="w-3.5 h-3.5" />
            {isSaving ? '保存中...' : isSaved ? '保存修改' : '确认保存'}
          </button>
        )}
      </div>
    </div>
  )
}

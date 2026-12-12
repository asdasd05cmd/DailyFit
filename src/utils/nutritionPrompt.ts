import type {
  AiActivityRecordProposal,
  AiFoodRecordProposal,
  AiMemory,
  AiRecordProposal,
  ChatMessage,
  FoodLog,
  FoodRecordDraftItem,
  MealType,
  UserProfile,
  WaterLog,
} from '../types/dailyfit'
import type { GeminiContent, GeminiPart } from './geminiClient'
import { getLocalDateString } from './date'
import { getMemoryCategoryMeta } from './memoryManager'

const MAX_HISTORY_MESSAGES = 12
const VALID_MEAL_TYPES: MealType[] = ['breakfast', 'lunch', 'dinner', 'snack']

export interface DailyContextSummary {
  profile?: UserProfile
  todayFoodLogs: FoodLog[]
  todayWaterLogs: WaterLog[]
  relevantMemories?: AiMemory[]
}

/**
 * 构建 Friendly-Professional 风格的 AI 营养师系统提示词，
 * 支持在信息明确时附加 ```dailyfit-record``` 结构化确认卡片数据。
 */
export function buildNutritionSystemInstruction(
  context: DailyContextSummary,
): { parts: GeminiPart[] } {
  const today = getLocalDateString()
  const p = context.profile

  const foodTotals = context.todayFoodLogs.reduce(
    (acc, item) => ({
      calories: acc.calories + item.calories,
      proteinG: Number((acc.proteinG + item.proteinG).toFixed(1)),
      fatG: Number((acc.fatG + item.fatG).toFixed(1)),
      carbsG: Number((acc.carbsG + item.carbsG).toFixed(1)),
    }),
    { calories: 0, proteinG: 0, fatG: 0, carbsG: 0 },
  )

  const totalWaterMl = context.todayWaterLogs.reduce(
    (sum, item) => sum + item.amountMl,
    0,
  )

  const profileSection = p
    ? [
        `用户昵称：${p.nickname || '未设置'}`,
        `身高/当前体重/目标体重：${p.heightCm}cm / ${p.currentWeightKg}kg / ${p.targetWeightKg}kg`,
        `每日目标：热量 ${p.dailyCalorieTarget} kcal、蛋白质 ${p.dailyProteinTargetG}g、碳水 ${p.dailyCarbsTargetG}g、脂肪 ${p.dailyFatTargetG}g、饮水 ${p.dailyWaterTargetMl}ml`,
      ].join('\n')
    : '用户尚未完善个人目标，默认参考 2000 kcal / 2000 ml 饮水。'

  const todaySection = [
    `当前日期：${today}`,
    `今日已记录饮食：${context.todayFoodLogs.length} 条，总计约 ${Math.round(foodTotals.calories)} kcal（蛋白质 ${foodTotals.proteinG}g、碳水 ${foodTotals.carbsG}g、脂肪 ${foodTotals.fatG}g）`,
    `今日已记录饮水：${totalWaterMl} ml`,
  ].join('\n')

  const memorySection =
    context.relevantMemories && context.relevantMemories.length > 0
      ? context.relevantMemories
          .map(
            (m) =>
              `- [${getMemoryCategoryMeta(m.category).label}] ${m.content}`,
          )
          .join('\n')
      : '（暂无已保存的长期记忆）'

  const systemText = `你是 DailyFit 的专属 AI 营养师与健康伙伴。请始终使用自然、亲切、通俗易懂的简体中文回复。

【性格与沟通风格（Friendly-Professional）】
1. 友好、自然、专业，不居高临下，不堆砌晦涩医学术语。
2. 适度主动：当结合今日背景发现明显营养或饮水缺口（例如蛋白质偏低、饮水明显不足）时，用温和鼓励的语气顺带提醒。
3. 回复结构清晰，必要时使用简短要点，方便手机阅读。

【图片与饮食/运动识别规范】
1. 当用户发来食物文字或图片，但关键信息（如分量、食材或烹饪方式）仍明显不确定、无法合理估算时：
   - 先用自然语言礼貌追问确认，**此时不要输出 dailyfit-record 代码块**。
2. 当信息已经足够合理估算（或用户补充确认后，或用户明确要求生成记录卡片），在自然语言回复末尾**附加一个约定格式的 JSON 代码块**（前端会自动把它渲染成可微调、可一键保存的交互卡片）：

饮食记录格式（kind 固定为 "food"，mealType 必须是 "breakfast" | "lunch" | "dinner" | "snack" 之一）：
\`\`\`dailyfit-record
{
  "kind": "food",
  "mealType": "lunch",
  "items": [
    {
      "name": "清蒸鸡胸肉",
      "portionDesc": "150g",
      "calories": 248,
      "proteinG": 46.5,
      "fatG": 5.4,
      "carbsG": 0
    }
  ],
  "confidenceNote": "热量与营养素按常规清蒸做法估算，可在下方微调后保存"
}
\`\`\`

运动记录格式（kind 固定为 "activity"）：
\`\`\`dailyfit-record
{
  "kind": "activity",
  "typeName": "户外慢跑",
  "durationMin": 30,
  "caloriesBurned": 260,
  "note": "配速平稳"
}
\`\`\`

注意：
- 代码块必须使用 \`\`\`dailyfit-record 包裹，内容必须是严格合法的 JSON（不能有注释或尾逗号），所有数字字段必须是纯数字（不带单位）。
- 仅在记录饮食或运动时输出该代码块；普通闲聊或营养知识问答不要输出代码块。
- 明确区分“估算值”与“精确值”。

【安全红线】
- 绝对不提供医疗诊断或替代医生处方。
- 绝对不鼓励极端节食、催吐或危险减重方式。
- 绝对不擅自建议调整任何处方药剂量；涉及疾病或用药问题时提醒咨询专业医生。

【用户背景与今日实时数据】
${profileSection}
${todaySection}

【AI 长期记忆（仅供个性化参考，请自然融入建议）】
${memorySection}`

  return {
    parts: [{ text: systemText }],
  }
}

function toSafeNumber(value: unknown, decimals: number = 1): number {
  const num = typeof value === 'number' ? value : Number.parseFloat(String(value))
  if (!Number.isFinite(num) || num < 0) return 0
  return decimals === 0 ? Math.round(num) : Number(num.toFixed(decimals))
}

function normalizeProposal(raw: unknown): AiRecordProposal | undefined {
  if (!raw || typeof raw !== 'object') return undefined
  const obj = raw as Record<string, unknown>

  if (obj.kind === 'food' && Array.isArray(obj.items)) {
    const mealTypeRaw = typeof obj.mealType === 'string' ? obj.mealType : ''
    const mealType: MealType = VALID_MEAL_TYPES.includes(
      mealTypeRaw as MealType,
    )
      ? (mealTypeRaw as MealType)
      : 'lunch'

    const items: FoodRecordDraftItem[] = obj.items
      .filter((item): item is Record<string, unknown> =>
        Boolean(item && typeof item === 'object'),
      )
      .map((item) => ({
        name:
          typeof item.name === 'string' && item.name.trim()
            ? item.name.trim()
            : '未命名食物',
        portionDesc:
          typeof item.portionDesc === 'string' && item.portionDesc.trim()
            ? item.portionDesc.trim()
            : undefined,
        calories: toSafeNumber(item.calories, 0),
        proteinG: toSafeNumber(item.proteinG, 1),
        fatG: toSafeNumber(item.fatG, 1),
        carbsG: toSafeNumber(item.carbsG, 1),
      }))

    if (items.length === 0) return undefined

    const proposal: AiFoodRecordProposal = {
      kind: 'food',
      mealType,
      items,
      confidenceNote:
        typeof obj.confidenceNote === 'string' && obj.confidenceNote.trim()
          ? obj.confidenceNote.trim()
          : undefined,
    }
    return proposal
  }

  if (obj.kind === 'activity') {
    const typeName =
      typeof obj.typeName === 'string' && obj.typeName.trim()
        ? obj.typeName.trim()
        : ''
    const durationMin = toSafeNumber(obj.durationMin, 0)
    if (!typeName || durationMin <= 0) return undefined

    const burned = toSafeNumber(obj.caloriesBurned, 0)
    const proposal: AiActivityRecordProposal = {
      kind: 'activity',
      typeName,
      durationMin,
      caloriesBurned: burned > 0 ? burned : undefined,
      note:
        typeof obj.note === 'string' && obj.note.trim()
          ? obj.note.trim()
          : undefined,
    }
    return proposal
  }

  return undefined
}

/**
 * 解析 AI 回复中的 ```dailyfit-record ... ``` 代码块：
 * 将原始 JSON 从正文剥离，返回干净的正文与结构化待确认卡片数据。
 */
export function parseDailyFitRecordFromReply(rawText: string): {
  displayText: string
  proposal?: AiRecordProposal
} {
  const blockRegex = /```dailyfit-record\s*([\s\S]*?)```/i
  const match = rawText.match(blockRegex)
  if (!match) {
    return { displayText: rawText.trim() }
  }

  const jsonStr = match[1].trim()
  let proposal: AiRecordProposal | undefined
  try {
    const parsed: unknown = JSON.parse(jsonStr)
    proposal = normalizeProposal(parsed)
  } catch {
    proposal = undefined
  }

  const displayText = rawText.replace(blockRegex, '').trim()
  return {
    displayText:
      displayText ||
      (proposal
        ? '已为你整理好估算记录卡片，请确认或微调数值后点击保存。'
        : rawText.trim()),
    proposal,
  }
}

/**
 * 将最近 N 条（默认 12 条）本地聊天记录与本轮新消息组装为 Gemini contents 格式。
 */
export function buildGeminiContents(
  history: ChatMessage[],
  currentTurn: {
    text: string
    imageBase64?: string
    imageMimeType?: string
  },
): GeminiContent[] {
  const recentHistory = history.slice(-MAX_HISTORY_MESSAGES)

  const contents: GeminiContent[] = recentHistory
    .filter((msg) => msg.text.trim().length > 0)
    .map((msg) => ({
      role: msg.role === 'assistant' ? 'model' : 'user',
      parts: [
        {
          text: msg.imageDataUrl
            ? `[此前附带了一张图片] ${msg.text}`
            : msg.text,
        },
      ],
    }))

  const currentParts: GeminiPart[] = []
  if (currentTurn.imageBase64 && currentTurn.imageMimeType) {
    currentParts.push({
      inlineData: {
        mimeType: currentTurn.imageMimeType,
        data: currentTurn.imageBase64,
      },
    })
  }
  currentParts.push({
    text: currentTurn.text,
  })

  contents.push({
    role: 'user',
    parts: currentParts,
  })

  return contents
}

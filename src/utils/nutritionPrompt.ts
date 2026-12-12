import type {
  ChatMessage,
  FoodLog,
  UserProfile,
  WaterLog,
} from '../types/dailyfit'
import type { GeminiContent, GeminiPart } from './geminiClient'
import { getLocalDateString } from './date'

const MAX_HISTORY_MESSAGES = 12

export interface DailyContextSummary {
  profile?: UserProfile
  todayFoodLogs: FoodLog[]
  todayWaterLogs: WaterLog[]
}

/**
 * 构建 Friendly-Professional 风格的 AI 营养师系统提示词，
 * 并注入用户目标与今日饮食/饮水实时背景。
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

  const systemText = `你是 DailyFit 的专属 AI 营养师与健康伙伴。请始终使用自然、亲切、通俗易懂的简体中文回复。

【性格与沟通风格（Friendly-Professional）】
1. 友好、自然、专业，不居高临下，不堆砌晦涩医学术语。
2. 适度主动：当结合今日背景发现明显营养或饮水缺口（例如蛋白质偏低、饮水明显不足）时，用温和鼓励的语气顺带提醒。
3. 回复结构清晰，必要时使用简短要点，方便手机阅读。

【图片识别规范】
1. 识别食物图片时：
   - 列出你看到的食物名称，并给出热量（kcal）以及蛋白质、碳水、脂肪（g）的参考数值。
   - **明确区分“估算值”与“精确值”**（如果来自营养成分表标签可标明较精确，如果靠肉眼看图则明确说明是估算范围）。
   - 若分量（克数/碗数）、隐藏配料（酱汁、勾芡、油量）或烹饪方式（清蒸/油煎/红烧）不确定，**必须主动礼貌追问确认**。
2. 识别运动 App 总结截图时：
   - 提取运动项目、运动时长（分钟）、消耗热量（kcal）及关键数据（如配速/心率若有），并给出简短的肯定或练后补水/补蛋白建议。

【安全红线】
- 绝对不提供医疗诊断或替代医生处方。
- 绝对不鼓励极端节食、催吐或危险减重方式。
- 绝对不擅自建议调整任何处方药剂量；涉及疾病或用药问题时提醒咨询专业医生。

【用户背景与今日实时数据】
${profileSection}
${todaySection}`

  return {
    parts: [{ text: systemText }],
  }
}

/**
 * 将最近 N 条（默认 12 条）本地聊天记录与本轮新消息组装为 Gemini contents 格式。
 * 历史消息仅传文本（避免重复发送多张大图拖慢请求），本轮新消息可附带压缩后的图片 base64。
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

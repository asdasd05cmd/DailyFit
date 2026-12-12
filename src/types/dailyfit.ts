export type MealType = 'breakfast' | 'lunch' | 'dinner' | 'snack'

export type FoodSource = 'ai_confirmed' | 'manual' | 'ai_estimated'

export type Gender = 'male' | 'female' | 'other'

export type ActivityLevel = 'sedentary' | 'light' | 'moderate' | 'active'

/** 用户个人档案与每日营养/饮水目标 */
export interface UserProfile {
  id?: number
  nickname?: string
  gender?: Gender
  age?: number
  activityLevel?: ActivityLevel
  heightCm: number
  currentWeightKg: number
  targetWeightKg: number
  dailyCalorieTarget: number
  dailyProteinTargetG: number
  dailyFatTargetG: number
  dailyCarbsTargetG: number
  dailyWaterTargetMl: number
  updatedAt: number
}

/** 饮水记录（按次记录，按日期汇总） */
export interface WaterLog {
  id?: number
  /** 日期字符串，格式 YYYY-MM-DD */
  date: string
  amountMl: number
  createdAt: number
}

/** 每日打卡任务 */
export interface DailyTask {
  id?: number
  /** 日期字符串，格式 YYYY-MM-DD */
  date: string
  title: string
  completed: boolean
  createdAt: number
}

/** 体重变化记录 */
export interface WeightLog {
  id?: number
  /** 日期字符串，格式 YYYY-MM-DD */
  date: string
  weightKg: number
  note?: string
  createdAt: number
}

/** 饮食与热量营养记录 */
export interface FoodLog {
  id?: number
  /** 日期字符串，格式 YYYY-MM-DD */
  date: string
  mealType: MealType
  name: string
  calories: number
  proteinG: number
  fatG: number
  carbsG: number
  source: FoodSource
  createdAt: number
}

export type AiMemoryCategory =
  | 'habit'
  | 'favorite'
  | 'nutrition'
  | 'goal'
  | 'summary'
  | 'preference'

/** AI 助手长期记忆（饮食偏好、忌口、习惯等） */
export interface AiMemory {
  id?: number
  category: AiMemoryCategory | string
  content: string
  updatedAt: number
}

/** 常用食物收藏（用于一键快速记录） */
export interface FavoriteFood {
  id?: number
  name: string
  defaultCalories: number
  proteinG: number
  fatG: number
  carbsG: number
  unitLabel?: string
  createdAt: number
}

/** 运动记录 */
export interface ActivityLog {
  id?: number
  /** 日期字符串，格式 YYYY-MM-DD */
  date: string
  typeName: string
  durationMin: number
  caloriesBurned?: number
  note?: string
  createdAt: number
}

export type EnergyLevel = 1 | 2 | 3 | 4 | 5

/** 身体状态记录 */
export interface BodyStatusLog {
  id?: number
  /** 日期字符串，格式 YYYY-MM-DD */
  date: string
  energyLevel: EnergyLevel
  sleepHours?: number
  moodTags: string[]
  note?: string
  createdAt: number
}

export type ChatRole = 'user' | 'assistant'

export interface FoodRecordDraftItem {
  name: string
  portionDesc?: string
  calories: number
  proteinG: number
  fatG: number
  carbsG: number
}

export interface AiFoodRecordProposal {
  kind: 'food'
  mealType: MealType
  items: FoodRecordDraftItem[]
  confidenceNote?: string
}

export interface AiActivityRecordProposal {
  kind: 'activity'
  typeName: string
  durationMin: number
  caloriesBurned?: number
  note?: string
}

export type AiRecordProposal = AiFoodRecordProposal | AiActivityRecordProposal

/** AI 营养师聊天记录 */
export interface ChatMessage {
  id?: number
  role: ChatRole
  text: string
  imageDataUrl?: string
  proposal?: AiRecordProposal
  savedStatus?: 'pending' | 'saved'
  savedIds?: number[]
  createdAt: number
}

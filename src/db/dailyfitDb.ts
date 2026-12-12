import Dexie, { type EntityTable } from 'dexie'
import type {
  AiMemory,
  DailyTask,
  FoodLog,
  UserProfile,
  WaterLog,
  WeightLog,
} from '../types/dailyfit'

export class DailyFitDB extends Dexie {
  userProfile!: EntityTable<UserProfile, 'id'>
  waterLogs!: EntityTable<WaterLog, 'id'>
  dailyTasks!: EntityTable<DailyTask, 'id'>
  weightLogs!: EntityTable<WeightLog, 'id'>
  foodLogs!: EntityTable<FoodLog, 'id'>
  aiMemories!: EntityTable<AiMemory, 'id'>

  constructor() {
    super('DailyFitDB')

    this.version(1).stores({
      userProfile: '++id, updatedAt',
      waterLogs: '++id, date, createdAt',
      dailyTasks: '++id, date, completed, createdAt',
      weightLogs: '++id, date, createdAt',
      foodLogs: '++id, date, mealType, source, createdAt',
      aiMemories: '++id, category, updatedAt',
    })
  }
}

export const db = new DailyFitDB()

/** 获取本地日期字符串（YYYY-MM-DD），避免时区偏差 */
export function getTodayDateString(): string {
  const now = new Date()
  const year = now.getFullYear()
  const month = String(now.getMonth() + 1).padStart(2, '0')
  const day = String(now.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

let initPromise: Promise<void> | null = null

/**
 * 首次打开应用时初始化默认数据：
 * 如果 userProfile 为空，则写入默认健康目标（2000 kcal / 2000 ml）和 3 条今日默认任务。
 * 通过事务与共享 Promise 防止 React StrictMode 下重复写入。
 */
export function ensureInitialData(): Promise<void> {
  if (initPromise) {
    return initPromise
  }

  initPromise = db
    .transaction('rw', db.userProfile, db.dailyTasks, async () => {
      const profileCount = await db.userProfile.count()
      if (profileCount > 0) {
        return
      }

      const now = Date.now()
      const today = getTodayDateString()

      await db.userProfile.add({
        heightCm: 170,
        currentWeightKg: 65,
        targetWeightKg: 60,
        dailyCalorieTarget: 2000,
        dailyProteinTargetG: 130,
        dailyFatTargetG: 65,
        dailyCarbsTargetG: 225,
        dailyWaterTargetMl: 2000,
        updatedAt: now,
      })

      await db.dailyTasks.bulkAdd([
        {
          date: today,
          title: '今日饮水达到 2000 ml',
          completed: false,
          createdAt: now,
        },
        {
          date: today,
          title: '记录三餐饮食与热量摄入',
          completed: false,
          createdAt: now + 1,
        },
        {
          date: today,
          title: '完成 30 分钟轻度有氧或拉伸',
          completed: false,
          createdAt: now + 2,
        },
      ])
    })
    .catch((error) => {
      initPromise = null
      throw error
    })

  return initPromise
}

// ---------- 基础读写封装 ----------

export async function getUserProfile(): Promise<UserProfile | undefined> {
  return db.userProfile.orderBy('id').first()
}

export async function saveUserProfile(
  profile: Omit<UserProfile, 'updatedAt'>,
): Promise<number | undefined> {
  const payload: UserProfile = {
    ...profile,
    updatedAt: Date.now(),
  }
  return db.userProfile.put(payload)
}

export async function getWaterLogsByDate(date: string): Promise<WaterLog[]> {
  return db.waterLogs.where('date').equals(date).sortBy('createdAt')
}

export async function addWaterLog(
  amountMl: number,
  date: string = getTodayDateString(),
): Promise<number | undefined> {
  return db.waterLogs.add({
    date,
    amountMl,
    createdAt: Date.now(),
  })
}

export async function getDailyTasksByDate(date: string): Promise<DailyTask[]> {
  return db.dailyTasks.where('date').equals(date).sortBy('createdAt')
}

export async function addDailyTask(
  title: string,
  date: string = getTodayDateString(),
): Promise<number | undefined> {
  return db.dailyTasks.add({
    date,
    title,
    completed: false,
    createdAt: Date.now(),
  })
}

export async function toggleDailyTask(
  id: number,
  completed: boolean,
): Promise<number> {
  return db.dailyTasks.update(id, { completed })
}

export async function getWeightLogs(): Promise<WeightLog[]> {
  return db.weightLogs.orderBy('date').reverse().toArray()
}

export async function addWeightLog(
  weightKg: number,
  note?: string,
  date: string = getTodayDateString(),
): Promise<number | undefined> {
  return db.weightLogs.add({
    date,
    weightKg,
    note,
    createdAt: Date.now(),
  })
}

export async function getFoodLogsByDate(date: string): Promise<FoodLog[]> {
  return db.foodLogs.where('date').equals(date).sortBy('createdAt')
}

export async function addFoodLog(
  log: Omit<FoodLog, 'id' | 'createdAt'>,
): Promise<number | undefined> {
  return db.foodLogs.add({
    ...log,
    createdAt: Date.now(),
  })
}

export async function getAiMemories(): Promise<AiMemory[]> {
  return db.aiMemories.orderBy('updatedAt').reverse().toArray()
}

export async function saveAiMemory(
  memory: Omit<AiMemory, 'updatedAt'>,
): Promise<number | undefined> {
  return db.aiMemories.put({
    ...memory,
    updatedAt: Date.now(),
  })
}

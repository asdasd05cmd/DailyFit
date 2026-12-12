import Dexie, { type EntityTable } from 'dexie'
import type {
  ActivityLog,
  AiActivityRecordProposal,
  AiFoodRecordProposal,
  AiMemory,
  BodyStatusLog,
  ChatMessage,
  DailyTask,
  FavoriteFood,
  FoodLog,
  UserProfile,
  WaterLog,
  WeightLog,
} from '../types/dailyfit'
import { getLocalDateString } from '../utils/date'

export class DailyFitDB extends Dexie {
  userProfile!: EntityTable<UserProfile, 'id'>
  waterLogs!: EntityTable<WaterLog, 'id'>
  dailyTasks!: EntityTable<DailyTask, 'id'>
  weightLogs!: EntityTable<WeightLog, 'id'>
  foodLogs!: EntityTable<FoodLog, 'id'>
  aiMemories!: EntityTable<AiMemory, 'id'>
  favoriteFoods!: EntityTable<FavoriteFood, 'id'>
  activityLogs!: EntityTable<ActivityLog, 'id'>
  bodyStatusLogs!: EntityTable<BodyStatusLog, 'id'>
  chatMessages!: EntityTable<ChatMessage, 'id'>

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

    this.version(2).stores({
      userProfile: '++id, updatedAt',
      waterLogs: '++id, date, createdAt',
      dailyTasks: '++id, date, completed, createdAt',
      weightLogs: '++id, date, createdAt',
      foodLogs: '++id, date, mealType, source, createdAt',
      aiMemories: '++id, category, updatedAt',
      favoriteFoods: '++id, name, createdAt',
    })

    this.version(3).stores({
      userProfile: '++id, updatedAt',
      waterLogs: '++id, date, createdAt',
      dailyTasks: '++id, date, completed, createdAt',
      weightLogs: '++id, date, createdAt',
      foodLogs: '++id, date, mealType, source, createdAt',
      aiMemories: '++id, category, updatedAt',
      favoriteFoods: '++id, name, createdAt',
      activityLogs: '++id, date, createdAt',
      bodyStatusLogs: '++id, date, createdAt',
    })

    this.version(4).stores({
      userProfile: '++id, updatedAt',
      waterLogs: '++id, date, createdAt',
      dailyTasks: '++id, date, completed, createdAt',
      weightLogs: '++id, date, createdAt',
      foodLogs: '++id, date, mealType, source, createdAt',
      aiMemories: '++id, category, updatedAt',
      favoriteFoods: '++id, name, createdAt',
      activityLogs: '++id, date, createdAt',
      bodyStatusLogs: '++id, date, createdAt',
      chatMessages: '++id, createdAt',
    })
  }
}

export const db = new DailyFitDB()

/** 获取本地日期字符串（YYYY-MM-DD），避免时区偏差 */
export function getTodayDateString(): string {
  return getLocalDateString()
}

let initPromise: Promise<void> | null = null

/**
 * 首次打开应用或升级数据库后初始化默认数据：
 * 1. 若 userProfile 为空，写入默认健康目标和 3 条今日默认任务。
 * 2. 若 favoriteFoods 为空，写入 5 条常见默认收藏食物。
 * 通过事务与共享 Promise 防止 React StrictMode 下重复写入。
 */
export function ensureInitialData(): Promise<void> {
  if (initPromise) {
    return initPromise
  }

  initPromise = db
    .transaction(
      'rw',
      db.userProfile,
      db.dailyTasks,
      db.favoriteFoods,
      async () => {
        const now = Date.now()
        const today = getTodayDateString()

        const profileCount = await db.userProfile.count()
        if (profileCount === 0) {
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
        }

        const favoriteCount = await db.favoriteFoods.count()
        if (favoriteCount === 0) {
          await db.favoriteFoods.bulkAdd([
            {
              name: '水煮鸡蛋',
              defaultCalories: 75,
              proteinG: 6.5,
              fatG: 5,
              carbsG: 0.6,
              unitLabel: '1 个（约50g）',
              createdAt: now,
            },
            {
              name: '香煎鸡胸肉',
              defaultCalories: 165,
              proteinG: 31,
              fatG: 3.6,
              carbsG: 0,
              unitLabel: '100g',
              createdAt: now + 1,
            },
            {
              name: '纯牛奶',
              defaultCalories: 150,
              proteinG: 8,
              fatG: 8,
              carbsG: 12,
              unitLabel: '1 盒（250ml）',
              createdAt: now + 2,
            },
            {
              name: '蒸米饭',
              defaultCalories: 174,
              proteinG: 3.9,
              fatG: 0.5,
              carbsG: 38.5,
              unitLabel: '1 碗（150g）',
              createdAt: now + 3,
            },
            {
              name: '香蕉',
              defaultCalories: 95,
              proteinG: 1.1,
              fatG: 0.3,
              carbsG: 24,
              unitLabel: '1 根（约100g）',
              createdAt: now + 4,
            },
          ])
        }
      },
    )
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

/** 撤销指定日期（默认今天）最近一条饮水记录 */
export async function undoLastWaterLog(
  date: string = getTodayDateString(),
): Promise<boolean> {
  const logs = await db.waterLogs.where('date').equals(date).sortBy('createdAt')
  const lastLog = logs[logs.length - 1]
  if (!lastLog?.id) {
    return false
  }
  await db.waterLogs.delete(lastLog.id)
  return true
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

export async function deleteDailyTask(id: number): Promise<void> {
  await db.dailyTasks.delete(id)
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

/** 按日期保存或更新体重记录（同一天仅保留一条最新记录） */
export async function upsertWeightLogByDate(
  weightKg: number,
  note?: string,
  date: string = getTodayDateString(),
): Promise<number | undefined> {
  const trimmedNote = note?.trim() ? note.trim() : undefined
  const existing = await db.weightLogs.where('date').equals(date).first()
  if (existing?.id !== undefined) {
    await db.weightLogs.update(existing.id, {
      weightKg,
      note: trimmedNote,
      createdAt: Date.now(),
    })
    return existing.id
  }
  return db.weightLogs.add({
    date,
    weightKg,
    note: trimmedNote,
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

export async function updateFoodLog(
  id: number,
  updates: Partial<Omit<FoodLog, 'id' | 'createdAt'>>,
): Promise<number> {
  return db.foodLogs.update(id, updates)
}

export async function deleteFoodLog(id: number): Promise<void> {
  await db.foodLogs.delete(id)
}

export async function getFavoriteFoods(): Promise<FavoriteFood[]> {
  return db.favoriteFoods.orderBy('createdAt').toArray()
}

export async function addFavoriteFood(
  food: Omit<FavoriteFood, 'id' | 'createdAt'>,
): Promise<number | undefined> {
  return db.favoriteFoods.add({
    ...food,
    unitLabel: food.unitLabel?.trim() ? food.unitLabel.trim() : undefined,
    createdAt: Date.now(),
  })
}

export async function deleteFavoriteFood(id: number): Promise<void> {
  await db.favoriteFoods.delete(id)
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

export async function deleteAiMemory(id: number): Promise<void> {
  await db.aiMemories.delete(id)
}

export async function addActivityLog(
  log: Omit<ActivityLog, 'id' | 'createdAt'>,
): Promise<number | undefined> {
  return db.activityLogs.add({
    ...log,
    typeName: log.typeName.trim(),
    note: log.note?.trim() ? log.note.trim() : undefined,
    createdAt: Date.now(),
  })
}

export async function deleteActivityLog(id: number): Promise<void> {
  await db.activityLogs.delete(id)
}

export async function updateActivityLog(
  id: number,
  updates: Partial<Omit<ActivityLog, 'id' | 'createdAt'>>,
): Promise<number> {
  return db.activityLogs.update(id, updates)
}

export async function addBodyStatusLog(
  log: Omit<BodyStatusLog, 'id' | 'createdAt'>,
): Promise<number | undefined> {
  return db.bodyStatusLogs.add({
    ...log,
    note: log.note?.trim() ? log.note.trim() : undefined,
    createdAt: Date.now(),
  })
}

export async function deleteBodyStatusLog(id: number): Promise<void> {
  await db.bodyStatusLogs.delete(id)
}

export async function addChatMessage(
  message: Omit<ChatMessage, 'id' | 'createdAt'>,
): Promise<number | undefined> {
  return db.chatMessages.add({
    ...message,
    createdAt: Date.now(),
  })
}

export async function updateChatMessage(
  id: number,
  updates: Partial<Omit<ChatMessage, 'id' | 'createdAt'>>,
): Promise<number> {
  return db.chatMessages.update(id, updates)
}

export async function clearChatMessages(): Promise<void> {
  await db.chatMessages.clear()
}

/**
 * 在单次 Dexie 事务内批量保存/更新 AI 饮食卡片记录，并用 modify() 精准更新聊天卡片状态，
 * 避免多次串行 IndexedDB 落盘导致手机端保存缓慢。
 */
export async function saveAiFoodProposal(
  messageId: number,
  proposal: AiFoodRecordProposal,
  existingSavedIds: number[] = [],
  date: string = getTodayDateString(),
): Promise<number[]> {
  const now = Date.now()
  return db.transaction('rw', [db.foodLogs, db.chatMessages], async () => {
    const nextIds: number[] = []
    const toUpdateCount = Math.min(proposal.items.length, existingSavedIds.length)

    // 1. 并发更新已存在记录
    const updatePromises: Promise<number>[] = []
    for (let i = 0; i < toUpdateCount; i++) {
      const item = proposal.items[i]
      const existingId = existingSavedIds[i]
      nextIds.push(existingId)
      updatePromises.push(
        db.foodLogs.update(existingId, {
          mealType: proposal.mealType,
          name: item.name,
          calories: item.calories,
          proteinG: item.proteinG,
          fatG: item.fatG,
          carbsG: item.carbsG,
        }),
      )
    }

    // 2. 批量新增多余条目
    const toInsert = proposal.items.slice(toUpdateCount).map((item, idx) => ({
      date,
      mealType: proposal.mealType,
      name: item.name,
      calories: item.calories,
      proteinG: item.proteinG,
      fatG: item.fatG,
      carbsG: item.carbsG,
      source: 'ai_confirmed' as const,
      createdAt: now + idx,
    }))

    // 3. 批量删除被移除的旧条目
    const toDeleteIds = existingSavedIds.slice(proposal.items.length)

    const [, insertedKeys] = await Promise.all([
      Promise.all(updatePromises),
      toInsert.length > 0
        ? db.foodLogs.bulkAdd(toInsert, { allKeys: true })
        : Promise.resolve([] as Array<number | undefined>),
      toDeleteIds.length > 0
        ? db.foodLogs.bulkDelete(toDeleteIds)
        : Promise.resolve(),
    ])

    for (const key of insertedKeys) {
      if (typeof key === 'number') {
        nextIds.push(key)
      }
    }

    // 4. 使用 modify() 精准更新聊天记录状态字段
    await db.chatMessages
      .where('id')
      .equals(messageId)
      .modify((msg) => {
        msg.proposal = proposal
        msg.savedStatus = 'saved'
        msg.savedIds = nextIds
      })

    return nextIds
  })
}

/**
 * 在单次 Dexie 事务内保存/更新 AI 运动卡片记录，并用 modify() 精准更新聊天卡片状态。
 */
export async function saveAiActivityProposal(
  messageId: number,
  proposal: AiActivityRecordProposal,
  existingSavedId?: number,
  date: string = getTodayDateString(),
): Promise<number[]> {
  return db.transaction('rw', [db.activityLogs, db.chatMessages], async () => {
    const nextIds: number[] = []

    if (existingSavedId !== undefined) {
      await db.activityLogs.update(existingSavedId, {
        typeName: proposal.typeName,
        durationMin: proposal.durationMin,
        caloriesBurned: proposal.caloriesBurned,
        note: proposal.note?.trim() || undefined,
      })
      nextIds.push(existingSavedId)
    } else {
      const newId = await db.activityLogs.add({
        date,
        typeName: proposal.typeName,
        durationMin: proposal.durationMin,
        caloriesBurned: proposal.caloriesBurned,
        note: proposal.note?.trim() || undefined,
        createdAt: Date.now(),
      })
      if (typeof newId === 'number') {
        nextIds.push(newId)
      }
    }

    await db.chatMessages
      .where('id')
      .equals(messageId)
      .modify((msg) => {
        msg.proposal = proposal
        msg.savedStatus = 'saved'
        msg.savedIds = nextIds
      })

    return nextIds
  })
}

// ---------- 数据导出 / 恢复 / 清空 ----------

export interface DailyFitBackupPayload {
  app: 'DailyFit'
  version: number
  exportedAt: string
  data: {
    userProfile: UserProfile[]
    waterLogs: WaterLog[]
    dailyTasks: DailyTask[]
    weightLogs: WeightLog[]
    foodLogs: FoodLog[]
    aiMemories: AiMemory[]
    favoriteFoods: FavoriteFood[]
    activityLogs: ActivityLog[]
    bodyStatusLogs: BodyStatusLog[]
  }
}

export async function exportAllData(): Promise<DailyFitBackupPayload> {
  const [
    userProfile,
    waterLogs,
    dailyTasks,
    weightLogs,
    foodLogs,
    aiMemories,
    favoriteFoods,
    activityLogs,
    bodyStatusLogs,
  ] = await Promise.all([
    db.userProfile.toArray(),
    db.waterLogs.toArray(),
    db.dailyTasks.toArray(),
    db.weightLogs.toArray(),
    db.foodLogs.toArray(),
    db.aiMemories.toArray(),
    db.favoriteFoods.toArray(),
    db.activityLogs.toArray(),
    db.bodyStatusLogs.toArray(),
  ])

  return {
    app: 'DailyFit',
    version: 3,
    exportedAt: new Date().toISOString(),
    data: {
      userProfile,
      waterLogs,
      dailyTasks,
      weightLogs,
      foodLogs,
      aiMemories,
      favoriteFoods,
      activityLogs,
      bodyStatusLogs,
    },
  }
}

export function validateBackupPayload(
  raw: unknown,
): DailyFitBackupPayload | null {
  if (!raw || typeof raw !== 'object') return null
  const obj = raw as Record<string, unknown>
  if (obj.app !== 'DailyFit' || !obj.data || typeof obj.data !== 'object') {
    return null
  }
  const data = obj.data as Record<string, unknown>
  const requiredKeys = [
    'userProfile',
    'waterLogs',
    'dailyTasks',
    'weightLogs',
    'foodLogs',
    'aiMemories',
  ]
  for (const key of requiredKeys) {
    if (!Array.isArray(data[key])) {
      return null
    }
  }

  return {
    app: 'DailyFit',
    version: typeof obj.version === 'number' ? obj.version : 3,
    exportedAt:
      typeof obj.exportedAt === 'string'
        ? obj.exportedAt
        : new Date().toISOString(),
    data: {
      userProfile: data.userProfile as UserProfile[],
      waterLogs: data.waterLogs as WaterLog[],
      dailyTasks: data.dailyTasks as DailyTask[],
      weightLogs: data.weightLogs as WeightLog[],
      foodLogs: data.foodLogs as FoodLog[],
      aiMemories: data.aiMemories as AiMemory[],
      favoriteFoods: Array.isArray(data.favoriteFoods)
        ? (data.favoriteFoods as FavoriteFood[])
        : [],
      activityLogs: Array.isArray(data.activityLogs)
        ? (data.activityLogs as ActivityLog[])
        : [],
      bodyStatusLogs: Array.isArray(data.bodyStatusLogs)
        ? (data.bodyStatusLogs as BodyStatusLog[])
        : [],
    },
  }
}

export async function importAllData(
  backup: DailyFitBackupPayload,
): Promise<void> {
  await db.transaction(
    'rw',
    [
      db.userProfile,
      db.waterLogs,
      db.dailyTasks,
      db.weightLogs,
      db.foodLogs,
      db.aiMemories,
      db.favoriteFoods,
      db.activityLogs,
      db.bodyStatusLogs,
    ],
    async () => {
      await Promise.all([
        db.userProfile.clear(),
        db.waterLogs.clear(),
        db.dailyTasks.clear(),
        db.weightLogs.clear(),
        db.foodLogs.clear(),
        db.aiMemories.clear(),
        db.favoriteFoods.clear(),
        db.activityLogs.clear(),
        db.bodyStatusLogs.clear(),
      ])

      if (backup.data.userProfile.length > 0) {
        await db.userProfile.bulkAdd(backup.data.userProfile)
      }
      if (backup.data.waterLogs.length > 0) {
        await db.waterLogs.bulkAdd(backup.data.waterLogs)
      }
      if (backup.data.dailyTasks.length > 0) {
        await db.dailyTasks.bulkAdd(backup.data.dailyTasks)
      }
      if (backup.data.weightLogs.length > 0) {
        await db.weightLogs.bulkAdd(backup.data.weightLogs)
      }
      if (backup.data.foodLogs.length > 0) {
        await db.foodLogs.bulkAdd(backup.data.foodLogs)
      }
      if (backup.data.aiMemories.length > 0) {
        await db.aiMemories.bulkAdd(backup.data.aiMemories)
      }
      if (backup.data.favoriteFoods.length > 0) {
        await db.favoriteFoods.bulkAdd(backup.data.favoriteFoods)
      }
      if (backup.data.activityLogs.length > 0) {
        await db.activityLogs.bulkAdd(backup.data.activityLogs)
      }
      if (backup.data.bodyStatusLogs.length > 0) {
        await db.bodyStatusLogs.bulkAdd(backup.data.bodyStatusLogs)
      }
    },
  )
}

export async function clearAllLocalData(): Promise<void> {
  await db.transaction(
    'rw',
    [
      db.userProfile,
      db.waterLogs,
      db.dailyTasks,
      db.weightLogs,
      db.foodLogs,
      db.aiMemories,
      db.favoriteFoods,
      db.activityLogs,
      db.bodyStatusLogs,
    ],
    async () => {
      await Promise.all([
        db.userProfile.clear(),
        db.waterLogs.clear(),
        db.dailyTasks.clear(),
        db.weightLogs.clear(),
        db.foodLogs.clear(),
        db.aiMemories.clear(),
        db.favoriteFoods.clear(),
        db.activityLogs.clear(),
        db.bodyStatusLogs.clear(),
      ])
    },
  )
  initPromise = null
  await ensureInitialData()
}

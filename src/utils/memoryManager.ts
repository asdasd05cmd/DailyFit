import { db, getAiMemories, saveAiMemory } from '../db/dailyfitDb'
import type { AiMemory, AiMemoryCategory } from '../types/dailyfit'
import { callGemini, extractGeminiText } from './geminiClient'

export interface MemoryCategoryMeta {
  value: AiMemoryCategory
  label: string
  badgeClass: string
}

export const MEMORY_CATEGORIES: MemoryCategoryMeta[] = [
  {
    value: 'goal',
    label: '长期目标',
    badgeClass: 'bg-[#34D399]/15 text-[#34D399] border-[#34D399]/30',
  },
  {
    value: 'preference',
    label: '个人偏好/忌口',
    badgeClass: 'bg-[#3B82F6]/15 text-[#3B82F6] border-[#3B82F6]/30',
  },
  {
    value: 'habit',
    label: '饮食习惯',
    badgeClass: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30',
  },
  {
    value: 'favorite',
    label: '常吃食物',
    badgeClass: 'bg-sky-500/15 text-sky-300 border-sky-500/30',
  },
  {
    value: 'nutrition',
    label: '营养特点',
    badgeClass: 'bg-amber-500/15 text-amber-300 border-amber-500/30',
  },
  {
    value: 'summary',
    label: '历史总结',
    badgeClass: 'bg-purple-500/15 text-purple-300 border-purple-500/30',
  },
]

const VALID_CATEGORIES = new Set<string>(MEMORY_CATEGORIES.map((c) => c.value))
const PRIORITY_CATEGORIES = new Set<string>(['goal', 'preference', 'summary'])

export function getMemoryCategoryMeta(category: string): MemoryCategoryMeta {
  return (
    MEMORY_CATEGORIES.find((c) => c.value === category) ?? {
      value: 'habit',
      label: category || '其他',
      badgeClass: 'bg-white/10 text-gray-300 border-white/15',
    }
  )
}

function normalizeText(text: string): string {
  return text.toLowerCase().replace(/[\s，。！？、,.!?;:：；"'“”‘’()（）]/g, '')
}

/** 提取中英文关键词与中文双字词（bigram），用于轻量相关性打分 */
function extractTokens(text: string): string[] {
  const cleaned = text.toLowerCase().trim()
  if (!cleaned) return []
  const tokens = new Set<string>()

  const wordMatches = cleaned.match(/[a-z0-9]+/g) ?? []
  for (const w of wordMatches) {
    if (w.length >= 2) tokens.add(w)
  }

  const cjkRuns = cleaned.match(/[\u4e00-\u9fff]+/g) ?? []
  for (const run of cjkRuns) {
    if (run.length <= 2) {
      tokens.add(run)
    } else {
      for (let i = 0; i < run.length - 1; i++) {
        tokens.add(run.slice(i, i + 2))
      }
    }
  }

  return Array.from(tokens)
}

/**
 * 筛选最相关的长期记忆注入 Gemini 上下文：
 * 1. 优先保留 goal / preference / summary（核心长期画像）。
 * 2. 结合当前对话 queryText 的关键词命中度与更新时间排序，最多返回 limit 条。
 */
export function selectRelevantMemories(
  queryText: string,
  allMemories: AiMemory[],
  limit: number = 10,
): AiMemory[] {
  if (allMemories.length === 0 || limit <= 0) return []

  const queryTokens = extractTokens(queryText)

  const priorityList = allMemories
    .filter((m) => PRIORITY_CATEGORIES.has(m.category))
    .sort((a, b) => b.updatedAt - a.updatedAt)

  const otherList = allMemories.filter(
    (m) => !PRIORITY_CATEGORIES.has(m.category),
  )

  const scoredOthers = otherList
    .map((memory) => {
      const targetNorm = normalizeText(memory.content)
      let matchScore = 0
      for (const token of queryTokens) {
        if (targetNorm.includes(token)) {
          matchScore += 2
        }
      }
      return { memory, matchScore }
    })
    .sort((a, b) => {
      if (b.matchScore !== a.matchScore) return b.matchScore - a.matchScore
      return b.memory.updatedAt - a.memory.updatedAt
    })

  // 优先类最多占 limit 的 60%（至少 6 条），留出空间给与当前话题最相关的习惯/常吃食物记忆
  const maxPriorityCount = Math.min(
    priorityList.length,
    Math.max(limit - Math.min(scoredOthers.length, 4), Math.ceil(limit * 0.6)),
  )

  const selected: AiMemory[] = priorityList.slice(0, maxPriorityCount)
  const remainingSlots = limit - selected.length

  if (remainingSlots > 0) {
    selected.push(
      ...scoredOthers.slice(0, remainingSlots).map((entry) => entry.memory),
    )
  }

  // 若仍有空位且优先类还有剩余，再补齐
  if (selected.length < limit && priorityList.length > maxPriorityCount) {
    selected.push(
      ...priorityList.slice(
        maxPriorityCount,
        maxPriorityCount + (limit - selected.length),
      ),
    )
  }

  return selected
}

function isSimilarContent(a: string, b: string): boolean {
  const na = normalizeText(a)
  const nb = normalizeText(b)
  if (!na || !nb) return false
  if (na === nb) return true
  if (na.includes(nb) || nb.includes(na)) return true

  const tokensA = new Set(extractTokens(a))
  const tokensB = new Set(extractTokens(b))
  if (tokensA.size === 0 || tokensB.size === 0) return false
  let overlap = 0
  for (const t of tokensA) {
    if (tokensB.has(t)) overlap += 1
  }
  const ratio = overlap / Math.min(tokensA.size, tokensB.size)
  return ratio >= 0.7
}

interface ExtractedMemoryItem {
  category: AiMemoryCategory
  content: string
}

function parseExtractedMemories(rawText: string): ExtractedMemoryItem[] {
  const cleaned = rawText
    .replace(/```(?:json)?\s*/gi, '')
    .replace(/```/g, '')
    .trim()

  if (!cleaned) return []

  let candidateList: unknown = null
  try {
    const direct: unknown = JSON.parse(cleaned)
    if (Array.isArray(direct)) {
      candidateList = direct
    } else if (
      direct &&
      typeof direct === 'object' &&
      'memories' in direct &&
      Array.isArray((direct as { memories: unknown }).memories)
    ) {
      candidateList = (direct as { memories: unknown }).memories
    }
  } catch {
    const arrayMatch = cleaned.match(/\[[\s\S]*\]/)
    if (arrayMatch) {
      try {
        candidateList = JSON.parse(arrayMatch[0])
      } catch {
        candidateList = null
      }
    }
  }

  if (!Array.isArray(candidateList)) {
    return []
  }

  return candidateList
    .filter((item): item is Record<string, unknown> =>
      Boolean(item && typeof item === 'object'),
    )
    .map((item) => {
      const rawCat =
        typeof item.category === 'string' ? item.category.trim() : ''
      const content =
        typeof item.content === 'string' ? item.content.trim() : ''
      if (!VALID_CATEGORIES.has(rawCat) || content.length < 2) {
        return null
      }
      return {
        category: rawCat as AiMemoryCategory,
        content: content.slice(0, 80),
      }
    })
    .filter((item): item is ExtractedMemoryItem => item !== null)
    .slice(0, 2)
}

/**
 * 对话后轻量异步调用 Gemini 提炼 0-2 条值得长期记住的用户习惯/偏好/目标，
 * 并与现有 aiMemories 去重合并写入 Dexie。失败时静默忽略，不影响主对话。
 */
export async function extractAndSaveMemories(
  userText: string,
  assistantText: string,
): Promise<AiMemory[]> {
  if (userText.trim().length < 4) return []

  try {
    const existingMemories = await getAiMemories()
    const existingBrief =
      existingMemories.length > 0
        ? existingMemories
            .slice(0, 20)
            .map((m) => `- [${m.category}] ${m.content}`)
            .join('\n')
        : '（暂无已有记忆）'

    const prompt = `请判断下面这一轮用户与营养师的对话中，是否包含值得【长期记住】的用户个人特征（如长期忌口/过敏、固定饮食习惯、常吃食物、长期减脂/增肌目标、常见营养缺口）。

要求：
1. 只提取明确属于用户长期特征的信息，不要记录一次性的临时寒暄或单顿普通记录。
2. 最多输出 0 到 2 条简洁中文记忆（每条不超过 40 字）；如果没有值得长期记住的内容，请直接输出空数组 []。
3. 分类 category 只能从以下 6 个值中选：habit, favorite, nutrition, goal, summary, preference。
4. 仅输出严格 JSON 数组，不要输出任何额外解释文字。

已有记忆（避免重复提取）：
${existingBrief}

本轮对话：
用户：${userText.slice(0, 500)}
营养师：${assistantText.slice(0, 500)}`

    const response = await callGemini({
      contents: [{ role: 'user', parts: [{ text: prompt }] }],
      generationConfig: {
        temperature: 0.1,
        maxOutputTokens: 2048,
        responseMimeType: 'application/json',
      },
    })

    const rawText = extractGeminiText(response)
    const extracted = parseExtractedMemories(rawText)
    if (extracted.length === 0) {
      if (rawText && rawText.trim() !== '[]') {
        console.warn('[DailyFit Memory] 未解析出有效记忆，原始输出：', rawText)
      }
      return []
    }

    const saved: AiMemory[] = []
    const currentAll = await db.aiMemories.toArray()

    for (const item of extracted) {
      const duplicate = currentAll.find(
        (m) =>
          m.category === item.category && isSimilarContent(m.content, item.content),
      )

      if (duplicate?.id !== undefined) {
        await saveAiMemory({
          id: duplicate.id,
          category: item.category,
          content: item.content,
        })
        saved.push({
          id: duplicate.id,
          category: item.category,
          content: item.content,
          updatedAt: Date.now(),
        })
      } else {
        const newId = await saveAiMemory({
          category: item.category,
          content: item.content,
        })
        const created: AiMemory = {
          id: newId,
          category: item.category,
          content: item.content,
          updatedAt: Date.now(),
        }
        currentAll.push(created)
        saved.push(created)
      }
    }

    return saved
  } catch (err) {
    console.warn('[DailyFit Memory] 自动提炼长期记忆失败：', err)
    return []
  }
}

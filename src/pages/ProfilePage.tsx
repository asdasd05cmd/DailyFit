import {
  useEffect,
  useRef,
  useState,
  type ChangeEvent,
  type FormEvent,
} from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import {
  AlertTriangle,
  Brain,
  Calculator,
  CheckCircle2,
  Database,
  Download,
  ExternalLink,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  Pencil,
  PlugZap,
  Plus,
  Save,
  ShieldCheck,
  Sparkles,
  Trash2,
  Upload,
  User,
} from 'lucide-react'
import {
  clearAllLocalData,
  db,
  deleteAiMemory,
  exportAllData,
  importAllData,
  saveAiMemory,
  saveUserProfile,
  validateBackupPayload,
  type DailyFitBackupPayload,
} from '../db/dailyfitDb'
import type {
  ActivityLevel,
  AiMemory,
  AiMemoryCategory,
  Gender,
} from '../types/dailyfit'
import { getLocalDateString } from '../utils/date'
import {
  getMemoryCategoryMeta,
  MEMORY_CATEGORIES,
} from '../utils/memoryManager'
import {
  clearGeminiApiKey,
  GEMINI_MODEL_OPTIONS,
  getStoredGeminiApiKey,
  getStoredGeminiModel,
  saveGeminiApiKey,
  saveGeminiModel,
  testGeminiConnection,
  type GeminiTestResult,
} from '../utils/geminiClient'

const ACTIVITY_OPTIONS: Array<{
  value: ActivityLevel
  label: string
  multiplier: number
}> = [
  { value: 'sedentary', label: '久坐（办公室/少运动）', multiplier: 1.2 },
  { value: 'light', label: '轻度（每周运动 1-3 天）', multiplier: 1.375 },
  { value: 'moderate', label: '中度（每周运动 3-5 天）', multiplier: 1.55 },
  { value: 'active', label: '高强度（每周运动 6-7 天）', multiplier: 1.725 },
]

export function ProfilePage() {
  const profile = useLiveQuery(() => db.userProfile.orderBy('id').first(), [])
  const aiMemories = useLiveQuery(
    () => db.aiMemories.orderBy('updatedAt').reverse().toArray(),
    [],
  )
  const fileInputRef = useRef<HTMLInputElement | null>(null)

  const [nickname, setNickname] = useState('')
  const [gender, setGender] = useState<Gender>('other')
  const [age, setAge] = useState('28')
  const [heightCm, setHeightCm] = useState('170')
  const [currentWeightKg, setCurrentWeightKg] = useState('65')
  const [targetWeightKg, setTargetWeightKg] = useState('60')
  const [activityLevel, setActivityLevel] = useState<ActivityLevel>('light')

  const [dailyCalorieTarget, setDailyCalorieTarget] = useState('2000')
  const [dailyProteinTargetG, setDailyProteinTargetG] = useState('130')
  const [dailyCarbsTargetG, setDailyCarbsTargetG] = useState('225')
  const [dailyFatTargetG, setDailyFatTargetG] = useState('65')
  const [dailyWaterTargetMl, setDailyWaterTargetMl] = useState('2000')

  const [statusMessage, setStatusMessage] = useState<string | null>(null)
  const [errorMessage, setErrorMessage] = useState<string | null>(null)

  const [pendingBackup, setPendingBackup] =
    useState<DailyFitBackupPayload | null>(null)
  const [confirmClear, setConfirmClear] = useState(false)

  // Gemini AI 配置状态
  const [geminiApiKey, setGeminiApiKey] = useState(() =>
    getStoredGeminiApiKey(),
  )
  const [hasSavedKey, setHasSavedKey] = useState(
    () => getStoredGeminiApiKey().length > 0,
  )
  const [showApiKey, setShowApiKey] = useState(false)
  const [geminiModel, setGeminiModel] = useState(() => getStoredGeminiModel())
  const [isTestingAi, setIsTestingAi] = useState(false)
  const [aiTestResult, setAiTestResult] = useState<GeminiTestResult | null>(
    null,
  )

  // AI 长期记忆管理状态
  const [newMemoryCategory, setNewMemoryCategory] =
    useState<AiMemoryCategory>('preference')
  const [newMemoryContent, setNewMemoryContent] = useState('')
  const [editingMemoryId, setEditingMemoryId] = useState<number | null>(null)
  const [editingMemoryCategory, setEditingMemoryCategory] =
    useState<AiMemoryCategory>('preference')
  const [editingMemoryContent, setEditingMemoryContent] = useState('')

  useEffect(() => {
    if (!profile) return
    setNickname(profile.nickname ?? '')
    setGender(profile.gender ?? 'other')
    setAge(String(profile.age ?? 28))
    setHeightCm(String(profile.heightCm))
    setCurrentWeightKg(String(profile.currentWeightKg))
    setTargetWeightKg(String(profile.targetWeightKg))
    setActivityLevel(profile.activityLevel ?? 'light')
    setDailyCalorieTarget(String(profile.dailyCalorieTarget))
    setDailyProteinTargetG(String(profile.dailyProteinTargetG))
    setDailyCarbsTargetG(String(profile.dailyCarbsTargetG))
    setDailyFatTargetG(String(profile.dailyFatTargetG))
    setDailyWaterTargetMl(String(profile.dailyWaterTargetMl))
  }, [profile])

  function showNotice(msg: string) {
    setErrorMessage(null)
    setStatusMessage(msg)
    window.setTimeout(() => {
      setStatusMessage((curr) => (curr === msg ? null : curr))
    }, 3500)
  }

  function handleEstimateTargets() {
    const h = Number.parseFloat(heightCm) || 170
    const w = Number.parseFloat(currentWeightKg) || 65
    const targetW = Number.parseFloat(targetWeightKg) || w
    const a = Number.parseInt(age, 10) || 28

    // Mifflin-St Jeor 基础代谢估算
    const genderOffset = gender === 'male' ? 5 : gender === 'female' ? -161 : -78
    const bmr = 10 * w + 6.25 * h - 5 * a + genderOffset
    const multiplier =
      ACTIVITY_OPTIONS.find((opt) => opt.value === activityLevel)?.multiplier ??
      1.375
    const tdee = bmr * multiplier

    let goalCalories = tdee
    let goalHint = '维持体重'
    if (targetW < w - 0.5) {
      goalCalories = Math.max(1200, tdee - 300)
      goalHint = '温和减脂'
    } else if (targetW > w + 0.5) {
      goalCalories = tdee + 250
      goalHint = '健康增重'
    }

    const calories = Math.round(goalCalories / 10) * 10
    const proteinG = Math.round(Math.max(w * 1.6, (calories * 0.25) / 4))
    const fatG = Math.round((calories * 0.25) / 9)
    const remainingForCarbs = Math.max(
      calories - proteinG * 4 - fatG * 9,
      calories * 0.3,
    )
    const carbsG = Math.round(remainingForCarbs / 4)
    const waterMl = Math.min(
      3500,
      Math.max(1800, Math.round((w * 33) / 100) * 100),
    )

    setDailyCalorieTarget(String(calories))
    setDailyProteinTargetG(String(proteinG))
    setDailyFatTargetG(String(fatG))
    setDailyCarbsTargetG(String(carbsG))
    setDailyWaterTargetMl(String(waterMl))

    showNotice(
      `已按「${goalHint}」为你估算目标：${calories} kcal / 饮水 ${waterMl} ml（记得点击下方“保存资料与目标”生效）`,
    )
  }

  async function handleSaveProfile(e: FormEvent) {
    e.preventDefault()
    await saveUserProfile({
      id: profile?.id,
      nickname: nickname.trim() || undefined,
      gender,
      age: Math.max(10, Math.min(120, Number.parseInt(age, 10) || 28)),
      activityLevel,
      heightCm: Math.max(100, Math.min(250, Number.parseFloat(heightCm) || 170)),
      currentWeightKg: Math.max(
        25,
        Math.min(300, Number.parseFloat(currentWeightKg) || 65),
      ),
      targetWeightKg: Math.max(
        25,
        Math.min(300, Number.parseFloat(targetWeightKg) || 60),
      ),
      dailyCalorieTarget: Math.max(
        800,
        Math.round(Number.parseFloat(dailyCalorieTarget) || 2000),
      ),
      dailyProteinTargetG: Math.max(
        20,
        Math.round(Number.parseFloat(dailyProteinTargetG) || 130),
      ),
      dailyFatTargetG: Math.max(
        15,
        Math.round(Number.parseFloat(dailyFatTargetG) || 65),
      ),
      dailyCarbsTargetG: Math.max(
        30,
        Math.round(Number.parseFloat(dailyCarbsTargetG) || 225),
      ),
      dailyWaterTargetMl: Math.max(
        500,
        Math.round(Number.parseFloat(dailyWaterTargetMl) || 2000),
      ),
    })
    showNotice('个人资料与每日营养/饮水目标已保存，全站图表与进度条已同步更新')
  }

  async function handleExportJson() {
    try {
      const payload = await exportAllData()
      const blob = new Blob([JSON.stringify(payload, null, 2)], {
        type: 'application/json;charset=utf-8',
      })
      const url = URL.createObjectURL(blob)
      const anchor = document.createElement('a')
      anchor.href = url
      anchor.download = `dailyfit-backup-${getLocalDateString()}.json`
      document.body.appendChild(anchor)
      anchor.click()
      document.body.removeChild(anchor)
      URL.revokeObjectURL(url)
      showNotice('已导出全部本地数据备份 (.json)')
    } catch {
      setErrorMessage('导出备份失败，请稍后重试')
    }
  }

  async function handleSelectBackupFile(e: ChangeEvent<HTMLInputElement>) {
    setErrorMessage(null)
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return

    try {
      const text = await file.text()
      const parsed: unknown = JSON.parse(text)
      const validated = validateBackupPayload(parsed)
      if (!validated) {
        setErrorMessage('备份文件格式无效：请上传由 DailyFit 导出的 .json 备份文件')
        return
      }
      setPendingBackup(validated)
    } catch {
      setErrorMessage('无法解析 JSON 文件，请检查文件是否完整')
    }
  }

  async function handleConfirmRestore() {
    if (!pendingBackup) return
    try {
      await importAllData(pendingBackup)
      setPendingBackup(null)
      showNotice('已成功从备份文件恢复全部本地数据')
    } catch {
      setErrorMessage('恢复数据时出错，请重试')
    }
  }

  async function handleConfirmClearAll() {
    await clearAllLocalData()
    setConfirmClear(false)
    showNotice('已清空本地历史数据并恢复初始默认设置')
  }

  function handleSaveGeminiKey() {
    const trimmed = geminiApiKey.trim()
    if (!trimmed) {
      setErrorMessage('请先输入 Gemini API Key 再点击保存')
      return
    }
    saveGeminiApiKey(trimmed)
    setGeminiApiKey(trimmed)
    setHasSavedKey(true)
    setAiTestResult(null)
    showNotice('Gemini API Key 已保存在当前浏览器本地')
  }

  function handleClearGeminiKey() {
    clearGeminiApiKey()
    setGeminiApiKey('')
    setHasSavedKey(false)
    setAiTestResult(null)
    showNotice('已清除本地保存的 Gemini API Key')
  }

  function handleChangeGeminiModel(nextModel: string) {
    setGeminiModel(nextModel)
    saveGeminiModel(nextModel)
    setAiTestResult(null)
    showNotice(`已切换默认 AI 模型为 ${nextModel}`)
  }

  async function handleTestGeminiConnection() {
    const trimmed = geminiApiKey.trim()
    if (trimmed) {
      saveGeminiApiKey(trimmed)
      setGeminiApiKey(trimmed)
      setHasSavedKey(true)
    }

    setIsTestingAi(true)
    setAiTestResult(null)
    try {
      const result = await testGeminiConnection(
        trimmed || undefined,
        geminiModel,
      )
      setAiTestResult(result)
    } finally {
      setIsTestingAi(false)
    }
  }

  async function handleAddMemory(e: FormEvent) {
    e.preventDefault()
    const trimmed = newMemoryContent.trim()
    if (!trimmed) return
    await saveAiMemory({
      category: newMemoryCategory,
      content: trimmed,
    })
    setNewMemoryContent('')
    showNotice('已新增一条 AI 长期记忆')
  }

  function startEditMemory(memory: AiMemory) {
    if (memory.id === undefined) return
    setEditingMemoryId(memory.id)
    const meta = getMemoryCategoryMeta(memory.category)
    setEditingMemoryCategory(meta.value)
    setEditingMemoryContent(memory.content)
  }

  async function handleSaveMemoryEdit(id: number) {
    const trimmed = editingMemoryContent.trim()
    if (!trimmed) return
    await saveAiMemory({
      id,
      category: editingMemoryCategory,
      content: trimmed,
    })
    setEditingMemoryId(null)
    showNotice('已更新该条 AI 长期记忆')
  }

  async function handleDeleteMemory(id: number | undefined) {
    if (id === undefined) return
    await deleteAiMemory(id)
    if (editingMemoryId === id) setEditingMemoryId(null)
    showNotice('已删除该条 AI 长期记忆')
  }

  function formatMemoryTime(ts: number): string {
    const d = new Date(ts)
    const yyyy = d.getFullYear()
    const mm = String(d.getMonth() + 1).padStart(2, '0')
    const dd = String(d.getDate()).padStart(2, '0')
    const hh = String(d.getHours()).padStart(2, '0')
    const min = String(d.getMinutes()).padStart(2, '0')
    return `${yyyy}-${mm}-${dd} ${hh}:${min}`
  }

  const backupRecordCount = pendingBackup
    ? pendingBackup.data.foodLogs.length +
      pendingBackup.data.waterLogs.length +
      pendingBackup.data.weightLogs.length +
      pendingBackup.data.dailyTasks.length +
      pendingBackup.data.activityLogs.length +
      pendingBackup.data.bodyStatusLogs.length +
      pendingBackup.data.aiMemories.length
    : 0

  return (
    <div className="space-y-6">
      <div>
        <p className="text-xs uppercase tracking-wider text-gray-400">
          个人档案、目标与数据管理
        </p>
        <h1 className="text-2xl font-bold tracking-tight text-white mt-1">
          我的设置
        </h1>
      </div>

      {statusMessage && (
        <div className="flex items-center gap-2 rounded-xl bg-[#34D399]/15 border border-[#34D399]/35 px-4 py-3 text-xs font-medium text-[#34D399]">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{statusMessage}</span>
        </div>
      )}

      {errorMessage && (
        <div className="flex items-center gap-2 rounded-xl bg-red-500/15 border border-red-500/35 px-4 py-3 text-xs font-medium text-red-300">
          <AlertTriangle className="w-4 h-4 shrink-0" />
          <span>{errorMessage}</span>
        </div>
      )}

      <form onSubmit={(e) => void handleSaveProfile(e)} className="space-y-6">
        {/* 个人基础资料表单 */}
        <section className="rounded-2xl bg-[#14181F] border border-white/10 p-6">
          <div className="flex flex-wrap items-center justify-between gap-3 mb-5">
            <div className="flex items-center gap-2.5">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#3B82F6]/15 text-[#3B82F6] border border-[#3B82F6]/30">
                <User className="w-5 h-5" />
              </div>
              <div>
                <h2 className="text-base font-semibold text-white">
                  个人基础资料
                </h2>
                <p className="text-xs text-gray-400">
                  用于估算每日热量与营养摄入目标
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={handleEstimateTargets}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#3B82F6]/15 hover:bg-[#3B82F6]/25 text-[#3B82F6] border border-[#3B82F6]/35 px-3.5 py-2 text-xs font-semibold transition cursor-pointer"
            >
              <Calculator className="w-3.5 h-3.5" />
              根据资料一键估算每日营养目标
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs text-gray-400 mb-1.5">昵称</label>
              <input
                type="text"
                value={nickname}
                onChange={(e) => setNickname(e.target.value)}
                placeholder="例如：阿明"
                className="w-full rounded-xl bg-[#090B0E] border border-white/10 px-3.5 py-2.5 text-sm text-white placeholder-gray-500 focus:outline-none focus:border-[#34D399]"
              />
            </div>

            <div>
              <label className="block text-xs text-gray-400 mb-1.5">性别</label>
              <select
                value={gender}
                onChange={(e) => setGender(e.target.value as Gender)}
                className="w-full rounded-xl bg-[#090B0E] border border-white/10 px-3.5 py-2.5 text-sm text-white focus:outline-none focus:border-[#34D399]"
              >
                <option value="male">男</option>
                <option value="female">女</option>
                <option value="other">保密 / 其他</option>
              </select>
            </div>

            <div>
              <label className="block text-xs text-gray-400 mb-1.5">年龄</label>
              <input
                type="number"
                min="10"
                max="120"
                value={age}
                onChange={(e) => setAge(e.target.value)}
                className="w-full rounded-xl bg-[#090B0E] border border-white/10 px-3.5 py-2.5 text-sm text-white focus:outline-none focus:border-[#34D399]"
              />
            </div>

            <div>
              <label className="block text-xs text-gray-400 mb-1.5">
                身高（cm）
              </label>
              <input
                type="number"
                step="0.5"
                min="100"
                max="250"
                required
                value={heightCm}
                onChange={(e) => setHeightCm(e.target.value)}
                className="w-full rounded-xl bg-[#090B0E] border border-white/10 px-3.5 py-2.5 text-sm text-white focus:outline-none focus:border-[#34D399]"
              />
            </div>

            <div>
              <label className="block text-xs text-gray-400 mb-1.5">
                当前体重（kg）
              </label>
              <input
                type="number"
                step="0.1"
                min="25"
                max="300"
                required
                value={currentWeightKg}
                onChange={(e) => setCurrentWeightKg(e.target.value)}
                className="w-full rounded-xl bg-[#090B0E] border border-white/10 px-3.5 py-2.5 text-sm text-white focus:outline-none focus:border-[#34D399]"
              />
            </div>

            <div>
              <label className="block text-xs text-gray-400 mb-1.5">
                目标体重（kg）
              </label>
              <input
                type="number"
                step="0.1"
                min="25"
                max="300"
                required
                value={targetWeightKg}
                onChange={(e) => setTargetWeightKg(e.target.value)}
                className="w-full rounded-xl bg-[#090B0E] border border-white/10 px-3.5 py-2.5 text-sm text-white focus:outline-none focus:border-[#34D399]"
              />
            </div>

            <div className="sm:col-span-2 md:col-span-3">
              <label className="block text-xs text-gray-400 mb-1.5">
                日常活动水平
              </label>
              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-2">
                {ACTIVITY_OPTIONS.map((opt) => (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => setActivityLevel(opt.value)}
                    className={`rounded-xl px-3 py-2.5 text-left text-xs font-medium border transition cursor-pointer ${
                      activityLevel === opt.value
                        ? 'bg-[#34D399]/15 text-[#34D399] border-[#34D399]/40'
                        : 'bg-[#090B0E] text-gray-400 border-white/10 hover:text-gray-200'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>
          </div>
        </section>

        {/* 营养与饮水目标表单 */}
        <section className="rounded-2xl bg-[#14181F] border border-white/10 p-6">
          <div className="flex flex-wrap items-center justify-between gap-3 mb-5">
            <div>
              <h2 className="text-base font-semibold text-white">
                每日营养与饮水目标
              </h2>
              <p className="text-xs text-gray-400 mt-0.5">
                可手动微调，保存后会立即同步到首页与趋势页图表
              </p>
            </div>
            <button
              type="submit"
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#34D399] hover:bg-[#10B981] text-[#090B0E] font-semibold px-5 py-2.5 text-sm transition cursor-pointer"
            >
              <Save className="w-4 h-4" />
              保存资料与目标
            </button>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-3">
            <div>
              <label className="block text-xs text-gray-400 mb-1.5">
                热量（kcal）
              </label>
              <input
                type="number"
                min="800"
                max="8000"
                required
                value={dailyCalorieTarget}
                onChange={(e) => setDailyCalorieTarget(e.target.value)}
                className="w-full rounded-xl bg-[#090B0E] border border-white/10 px-3 py-2.5 text-sm text-[#34D399] font-semibold focus:outline-none focus:border-[#34D399]"
              />
            </div>

            <div>
              <label className="block text-xs text-gray-400 mb-1.5">
                蛋白质（g）
              </label>
              <input
                type="number"
                min="20"
                max="500"
                required
                value={dailyProteinTargetG}
                onChange={(e) => setDailyProteinTargetG(e.target.value)}
                className="w-full rounded-xl bg-[#090B0E] border border-white/10 px-3 py-2.5 text-sm text-white focus:outline-none focus:border-[#34D399]"
              />
            </div>

            <div>
              <label className="block text-xs text-gray-400 mb-1.5">
                碳水（g）
              </label>
              <input
                type="number"
                min="30"
                max="1000"
                required
                value={dailyCarbsTargetG}
                onChange={(e) => setDailyCarbsTargetG(e.target.value)}
                className="w-full rounded-xl bg-[#090B0E] border border-white/10 px-3 py-2.5 text-sm text-white focus:outline-none focus:border-[#34D399]"
              />
            </div>

            <div>
              <label className="block text-xs text-gray-400 mb-1.5">
                脂肪（g）
              </label>
              <input
                type="number"
                min="15"
                max="300"
                required
                value={dailyFatTargetG}
                onChange={(e) => setDailyFatTargetG(e.target.value)}
                className="w-full rounded-xl bg-[#090B0E] border border-white/10 px-3 py-2.5 text-sm text-white focus:outline-none focus:border-[#34D399]"
              />
            </div>

            <div className="col-span-2 sm:col-span-1">
              <label className="block text-xs text-gray-400 mb-1.5">
                饮水（ml）
              </label>
              <input
                type="number"
                min="500"
                max="10000"
                step="100"
                required
                value={dailyWaterTargetMl}
                onChange={(e) => setDailyWaterTargetMl(e.target.value)}
                className="w-full rounded-xl bg-[#090B0E] border border-white/10 px-3 py-2.5 text-sm text-[#3B82F6] font-semibold focus:outline-none focus:border-[#3B82F6]"
              />
            </div>
          </div>
        </section>
      </form>

      {/* Gemini AI 配置卡片 */}
      <section className="rounded-2xl bg-[#14181F] border border-white/10 p-6 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#34D399]/15 text-[#34D399] border border-[#34D399]/30">
              <Sparkles className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-semibold text-white">
                Gemini AI 配置
              </h2>
              <p className="text-xs text-gray-400">
                配置个人免费 API Key，仅保存在本机浏览器中
              </p>
            </div>
          </div>

          <span
            className={`inline-flex items-center rounded-full px-3 py-1 text-xs font-medium border ${
              hasSavedKey
                ? 'bg-[#34D399]/15 text-[#34D399] border-[#34D399]/30'
                : 'bg-white/5 text-gray-400 border-white/10'
            }`}
          >
            {hasSavedKey ? '已保存本地 Key' : '未配置 Key'}
          </span>
        </div>

        <div className="rounded-xl bg-[#090B0E] border border-white/5 px-4 py-3 text-xs text-gray-300 leading-relaxed flex flex-wrap items-center justify-between gap-2">
          <span>
            可在 Google AI Studio 免费申请个人 API Key；密钥仅存于当前浏览器的{' '}
            <code className="text-[#34D399]">localStorage</code>
            ，不会写入代码仓库。
          </span>
          <a
            href="https://aistudio.google.com/"
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1 text-[#3B82F6] hover:text-[#60A5FA] font-medium shrink-0"
          >
            前往 Google AI Studio
            <ExternalLink className="w-3.5 h-3.5" />
          </a>
        </div>

        <div className="space-y-4">
          <div>
            <label
              htmlFor="gemini-api-key"
              className="block text-xs text-gray-400 mb-1.5"
            >
              Gemini API Key
            </label>
            <div className="flex flex-col sm:flex-row gap-2.5">
              <div className="relative flex-1">
                <input
                  id="gemini-api-key"
                  type={showApiKey ? 'text' : 'password'}
                  value={geminiApiKey}
                  onChange={(e) => setGeminiApiKey(e.target.value)}
                  placeholder="粘贴你的 Gemini API Key（支持 AQ. 或 AIza 开头）"
                  autoComplete="off"
                  className="w-full rounded-xl bg-[#090B0E] border border-white/10 pl-3.5 pr-10 py-2.5 text-sm text-white placeholder-gray-500 focus:outline-none focus:border-[#34D399]"
                />
                <button
                  type="button"
                  onClick={() => setShowApiKey((prev) => !prev)}
                  aria-label={showApiKey ? '隐藏 API Key' : '显示 API Key'}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-lg p-1 text-gray-400 hover:text-white transition cursor-pointer"
                >
                  {showApiKey ? (
                    <EyeOff className="w-4 h-4" />
                  ) : (
                    <Eye className="w-4 h-4" />
                  )}
                </button>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={handleSaveGeminiKey}
                  className="rounded-xl bg-[#34D399] hover:bg-[#10B981] text-[#090B0E] font-semibold px-4 py-2.5 text-sm transition cursor-pointer"
                >
                  保存 Key
                </button>
                <button
                  type="button"
                  onClick={handleClearGeminiKey}
                  disabled={!hasSavedKey && !geminiApiKey}
                  className="rounded-xl bg-white/5 hover:bg-white/10 disabled:opacity-40 disabled:cursor-not-allowed text-gray-300 border border-white/10 px-3.5 py-2.5 text-sm transition cursor-pointer"
                >
                  清除
                </button>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-end">
            <div className="sm:col-span-8">
              <label
                htmlFor="gemini-model-select"
                className="block text-xs text-gray-400 mb-1.5"
              >
                选择 Gemini 模型
              </label>
              <select
                id="gemini-model-select"
                value={geminiModel}
                onChange={(e) => handleChangeGeminiModel(e.target.value)}
                className="w-full rounded-xl bg-[#090B0E] border border-white/10 px-3.5 py-2.5 text-sm text-white focus:outline-none focus:border-[#34D399]"
              >
                {GEMINI_MODEL_OPTIONS.map((opt) => (
                  <option key={opt.id} value={opt.id}>
                    {opt.label}
                  </option>
                ))}
              </select>
              <p className="text-[11px] text-gray-500 mt-1.5">
                {
                  GEMINI_MODEL_OPTIONS.find((opt) => opt.id === geminiModel)
                    ?.description
                }
              </p>
            </div>

            <div className="sm:col-span-4">
              <button
                type="button"
                onClick={() => void handleTestGeminiConnection()}
                disabled={isTestingAi}
                className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-[#3B82F6]/15 hover:bg-[#3B82F6]/25 disabled:opacity-50 text-[#3B82F6] border border-[#3B82F6]/35 px-4 py-2.5 text-sm font-semibold transition cursor-pointer"
              >
                {isTestingAi ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    正在测试...
                  </>
                ) : (
                  <>
                    <PlugZap className="w-4 h-4" />
                    测试 AI 连接
                  </>
                )}
              </button>
            </div>
          </div>

          {aiTestResult && (
            <div
              className={`rounded-xl border px-4 py-3 text-xs leading-relaxed ${
                aiTestResult.ok
                  ? 'bg-[#34D399]/15 border-[#34D399]/35 text-[#34D399]'
                  : 'bg-red-500/15 border-red-500/35 text-red-300'
              }`}
            >
              {aiTestResult.ok ? (
                <div className="flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                  <span>
                    连接成功！当前模型 <strong>{aiTestResult.model}</strong>{' '}
                    已正常响应（回复：{aiTestResult.reply}）。
                  </span>
                </div>
              ) : (
                <div className="flex items-start gap-2">
                  <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>连接失败：{aiTestResult.error}</span>
                </div>
              )}
            </div>
          )}
        </div>
      </section>

      {/* AI 长期记忆管理面板 */}
      <section className="rounded-2xl bg-[#14181F] border border-white/10 p-6 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#34D399]/15 text-[#34D399] border border-[#34D399]/30">
              <Brain className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-semibold text-white">
                AI 长期记忆管理
              </h2>
              <p className="text-xs text-gray-400">
                记录你的饮食偏好、忌口与长期目标，对话时自动按相关性注入 AI 上下文
              </p>
            </div>
          </div>

          <span className="inline-flex items-center rounded-full bg-white/5 px-3 py-1 text-xs font-medium text-gray-300 border border-white/10 tabular-nums">
            共 {aiMemories?.length ?? 0} 条记忆
          </span>
        </div>

        {/* 手动新增记忆表单 */}
        <form
          onSubmit={(e) => void handleAddMemory(e)}
          className="grid grid-cols-1 sm:grid-cols-12 gap-2.5"
        >
          <div className="sm:col-span-3">
            <select
              value={newMemoryCategory}
              onChange={(e) =>
                setNewMemoryCategory(e.target.value as AiMemoryCategory)
              }
              aria-label="选择记忆分类"
              className="w-full rounded-xl bg-[#090B0E] border border-white/10 px-3 py-2.5 text-sm text-white focus:outline-none focus:border-[#34D399]"
            >
              {MEMORY_CATEGORIES.map((cat) => (
                <option key={cat.value} value={cat.value}>
                  {cat.label}
                </option>
              ))}
            </select>
          </div>
          <div className="sm:col-span-7">
            <input
              type="text"
              value={newMemoryContent}
              onChange={(e) => setNewMemoryContent(e.target.value)}
              placeholder="例如：乳糖不耐受，不喝纯牛奶，偏好燕麦奶或酸奶"
              aria-label="新增 AI 长期记忆内容"
              className="w-full rounded-xl bg-[#090B0E] border border-white/10 px-3.5 py-2.5 text-sm text-white placeholder-gray-500 focus:outline-none focus:border-[#34D399]"
            />
          </div>
          <div className="sm:col-span-2">
            <button
              type="submit"
              className="w-full inline-flex items-center justify-center gap-1 rounded-xl bg-[#34D399] hover:bg-[#10B981] text-[#090B0E] font-semibold px-3 py-2.5 text-sm transition cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              添加
            </button>
          </div>
        </form>

        {/* 已有记忆列表 */}
        {!aiMemories || aiMemories.length === 0 ? (
          <div className="rounded-xl bg-[#090B0E] border border-dashed border-white/10 py-6 px-4 text-center text-xs text-gray-500">
            暂无长期记忆。你可以手动添加忌口与偏好，或在「AI 营养」聊天时由 AI 自动提炼保存。
          </div>
        ) : (
          <ul className="space-y-2.5">
            {aiMemories.map((memory) => {
              const meta = getMemoryCategoryMeta(memory.category)
              const isEditing = editingMemoryId === memory.id

              return (
                <li
                  key={memory.id}
                  className="rounded-xl bg-[#090B0E] border border-white/10 p-3.5"
                >
                  {isEditing && memory.id !== undefined ? (
                    <div className="space-y-2.5">
                      <div className="flex flex-col sm:flex-row gap-2">
                        <select
                          value={editingMemoryCategory}
                          onChange={(e) =>
                            setEditingMemoryCategory(
                              e.target.value as AiMemoryCategory,
                            )
                          }
                          aria-label="编辑记忆分类"
                          className="sm:w-36 rounded-lg bg-[#14181F] border border-white/15 px-2.5 py-1.5 text-xs text-white focus:outline-none focus:border-[#34D399]"
                        >
                          {MEMORY_CATEGORIES.map((cat) => (
                            <option key={cat.value} value={cat.value}>
                              {cat.label}
                            </option>
                          ))}
                        </select>
                        <input
                          type="text"
                          value={editingMemoryContent}
                          onChange={(e) =>
                            setEditingMemoryContent(e.target.value)
                          }
                          aria-label="编辑记忆内容"
                          className="flex-1 rounded-lg bg-[#14181F] border border-white/15 px-3 py-1.5 text-xs text-white focus:outline-none focus:border-[#34D399]"
                        />
                      </div>
                      <div className="flex items-center justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => setEditingMemoryId(null)}
                          className="rounded-lg bg-white/5 hover:bg-white/10 text-gray-300 px-3 py-1.5 text-xs transition cursor-pointer"
                        >
                          取消
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            memory.id !== undefined &&
                            void handleSaveMemoryEdit(memory.id)
                          }
                          className="rounded-lg bg-[#34D399] hover:bg-[#10B981] text-[#090B0E] font-semibold px-3.5 py-1.5 text-xs transition cursor-pointer"
                        >
                          保存修改
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0 flex-1 space-y-1.5">
                        <div className="flex flex-wrap items-center gap-2">
                          <span
                            className={`rounded-full px-2.5 py-0.5 text-[11px] font-medium border ${meta.badgeClass}`}
                          >
                            {meta.label}
                          </span>
                          <span className="text-[11px] text-gray-500 tabular-nums">
                            更新于 {formatMemoryTime(memory.updatedAt)}
                          </span>
                        </div>
                        <p className="text-sm text-gray-200 leading-relaxed break-words">
                          {memory.content}
                        </p>
                      </div>

                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => startEditMemory(memory)}
                          aria-label="编辑记忆"
                          className="rounded-lg p-1.5 text-gray-400 hover:text-[#3B82F6] hover:bg-[#3B82F6]/10 transition cursor-pointer"
                          title="编辑"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleDeleteMemory(memory.id)}
                          aria-label="删除记忆"
                          className="rounded-lg p-1.5 text-gray-400 hover:text-red-400 hover:bg-red-500/10 transition cursor-pointer"
                          title="删除"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  )}
                </li>
              )
            })}
          </ul>
        )}
      </section>

      {/* 数据备份与恢复卡片 */}
      <section className="rounded-2xl bg-[#14181F] border border-white/10 p-6 space-y-4">
        <div className="flex items-center gap-2.5">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#34D399]/15 text-[#34D399] border border-[#34D399]/30">
            <Database className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-base font-semibold text-white">
              数据备份与恢复
            </h2>
            <p className="text-xs text-gray-400">
              将本机全部饮食、饮水、体重、运动与任务数据导出为 JSON 文件保存
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={() => void handleExportJson()}
            className="inline-flex items-center gap-2 rounded-xl bg-[#34D399]/15 hover:bg-[#34D399]/25 text-[#34D399] border border-[#34D399]/35 px-4 py-2.5 text-sm font-medium transition cursor-pointer"
          >
            <Download className="w-4 h-4" />
            导出全部数据 (.json)
          </button>

          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center gap-2 rounded-xl bg-[#3B82F6]/15 hover:bg-[#3B82F6]/25 text-[#3B82F6] border border-[#3B82F6]/35 px-4 py-2.5 text-sm font-medium transition cursor-pointer"
          >
            <Upload className="w-4 h-4" />
            从备份恢复 (.json)
          </button>

          <input
            ref={fileInputRef}
            type="file"
            accept=".json,application/json"
            onChange={(e) => void handleSelectBackupFile(e)}
            className="hidden"
          />
        </div>

        {pendingBackup && (
          <div className="rounded-xl bg-amber-500/10 border border-amber-500/30 p-4 space-y-3">
            <p className="text-xs text-amber-200 leading-relaxed">
              已校验备份文件（导出时间：{pendingBackup.exportedAt.slice(0, 10)}
              ，包含约 {backupRecordCount}{' '}
              条健康记录）。恢复操作将<strong>覆盖当前浏览器里的全部数据</strong>
              ，是否继续？
            </p>
            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={() => void handleConfirmRestore()}
                className="rounded-xl bg-amber-400 hover:bg-amber-300 text-[#090B0E] font-semibold px-4 py-2 text-xs transition cursor-pointer"
              >
                确认覆盖并恢复
              </button>
              <button
                type="button"
                onClick={() => setPendingBackup(null)}
                className="rounded-xl bg-white/10 hover:bg-white/15 text-gray-200 px-4 py-2 text-xs transition cursor-pointer"
              >
                取消
              </button>
            </div>
          </div>
        )}
      </section>

      {/* 隐私与安全说明卡片 */}
      <section className="rounded-2xl bg-[#14181F] border border-white/10 p-6 space-y-4">
        <div className="flex items-center gap-2.5">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#3B82F6]/15 text-[#3B82F6] border border-[#3B82F6]/30">
            <ShieldCheck className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-base font-semibold text-white">
              隐私与安全说明
            </h2>
            <p className="text-xs text-gray-400">
              本地优先存储，不上传个人健康数据
            </p>
          </div>
        </div>

        <div className="rounded-xl bg-[#090B0E] border border-white/5 p-4 space-y-2.5 text-xs text-gray-300 leading-relaxed">
          <p>
            • 你的全部饮食、体重、饮水、运动、任务和身体状态数据，目前
            <strong className="text-[#34D399]">
              仅保存在你当前浏览器的本地 IndexedDB 数据库中
            </strong>
            ，不会上传到任何第三方服务器。
          </p>
          <p className="flex items-start gap-1.5 text-gray-400">
            <KeyRound className="w-3.5 h-3.5 text-[#3B82F6] shrink-0 mt-0.5" />
            <span>
              个人 Gemini API Key 仅保存在当前浏览器本地存储，并通过安全代理转发至 Google Gemini API，绝不写死在前端代码或提交到 Git 仓库。
            </span>
          </p>
        </div>

        <div className="pt-2 border-t border-white/5">
          {!confirmClear ? (
            <button
              type="button"
              onClick={() => setConfirmClear(true)}
              className="inline-flex items-center gap-1.5 rounded-xl bg-red-500/10 hover:bg-red-500/20 text-red-400 border border-red-500/25 px-4 py-2 text-xs font-medium transition cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" />
              清空本地数据
            </button>
          ) : (
            <div className="rounded-xl bg-red-500/10 border border-red-500/30 p-4 space-y-3">
              <p className="text-xs text-red-200">
                确定要清空全部本地记录并恢复初始默认设置吗？此操作无法撤销，建议先点击上方“导出全部数据”留存备份。
              </p>
              <div className="flex items-center gap-2.5">
                <button
                  type="button"
                  onClick={() => void handleConfirmClearAll()}
                  className="rounded-xl bg-red-500 hover:bg-red-400 text-white font-semibold px-4 py-2 text-xs transition cursor-pointer"
                >
                  确认清空全部数据
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmClear(false)}
                  className="rounded-xl bg-white/10 hover:bg-white/15 text-gray-200 px-4 py-2 text-xs transition cursor-pointer"
                >
                  取消
                </button>
              </div>
            </div>
          )}
        </div>
      </section>
    </div>
  )
}

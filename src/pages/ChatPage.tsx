import {
  useEffect,
  useRef,
  useState,
  type ChangeEvent,
  type FormEvent,
  type KeyboardEvent,
} from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import {
  AlertTriangle,
  ArrowRight,
  ImagePlus,
  KeyRound,
  Loader2,
  Send,
  Sparkles,
  Trash2,
  User,
  X,
} from 'lucide-react'
import {
  addChatMessage,
  clearChatMessages,
  db,
} from '../db/dailyfitDb'
import { AiRecordCard } from '../components/AiRecordCard'
import { SimpleMarkdown } from '../components/SimpleMarkdown'
import type { AiRecordProposal } from '../types/dailyfit'
import { getLocalDateString } from '../utils/date'
import {
  callGemini,
  extractGeminiText,
  getStoredGeminiApiKey,
  getStoredGeminiModel,
} from '../utils/geminiClient'
import {
  compressImageToJpeg,
  type CompressedImageResult,
} from '../utils/imageCompress'
import {
  buildGeminiContents,
  buildNutritionSystemInstruction,
  parseDailyFitRecordFromReply,
} from '../utils/nutritionPrompt'
import {
  extractAndSaveMemories,
  selectRelevantMemories,
} from '../utils/memoryManager'

interface ChatPageProps {
  onNavigateToProfile?: () => void
}

const QUICK_PROMPTS = [
  '今天还剩多少热量可以吃？',
  '帮我搭配一顿 500 千卡左右的高蛋白晚餐',
  '减脂期晚上有点饿，吃什么加餐比较好？',
]

export function ChatPage({ onNavigateToProfile }: ChatPageProps) {
  const today = getLocalDateString()
  const hasApiKey = getStoredGeminiApiKey().length > 0
  const currentModel = getStoredGeminiModel()

  const messages = useLiveQuery(
    () => db.chatMessages.orderBy('createdAt').toArray(),
    [],
  )
  const profile = useLiveQuery(() => db.userProfile.orderBy('id').first(), [])
  const todayFoodLogs = useLiveQuery(
    () => db.foodLogs.where('date').equals(today).toArray(),
    [today],
  )
  const todayWaterLogs = useLiveQuery(
    () => db.waterLogs.where('date').equals(today).toArray(),
    [today],
  )
  const allMemories = useLiveQuery(() => db.aiMemories.toArray(), [])

  const [inputText, setInputText] = useState('')
  const [pendingImage, setPendingImage] =
    useState<CompressedImageResult | null>(null)
  const [isCompressing, setIsCompressing] = useState(false)
  const [isSending, setIsSending] = useState(false)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)
  const [memoryToast, setMemoryToast] = useState<string | null>(null)

  const fileInputRef = useRef<HTMLInputElement | null>(null)
  const textareaRef = useRef<HTMLTextAreaElement | null>(null)
  const bottomRef = useRef<HTMLDivElement | null>(null)

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [messages?.length, isSending])

  async function handleSelectImage(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return

    setErrorMsg(null)
    setIsCompressing(true)
    try {
      const compressed = await compressImageToJpeg(file)
      setPendingImage(compressed)
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : '图片处理失败，请重试',
      )
    } finally {
      setIsCompressing(false)
    }
  }

  async function sendMessage(overrideText?: string) {
    if (isSending || isCompressing) return

    const rawText = (overrideText ?? inputText).trim()
    const attachedImage = pendingImage

    if (!rawText && !attachedImage) {
      return
    }

    const userText =
      rawText || '请帮我分析这张图片中的食物营养信息或运动记录总结。'

    setErrorMsg(null)
    setInputText('')
    setPendingImage(null)
    setIsSending(true)

    try {
      const historyBeforeTurn = messages ?? []

      // 先将用户消息写入本地持久化
      await addChatMessage({
        role: 'user',
        text: userText,
        imageDataUrl: attachedImage?.dataUrl,
      })

      const relevantMemories = selectRelevantMemories(
        userText,
        allMemories ?? [],
        10,
      )

      const systemInstruction = buildNutritionSystemInstruction({
        profile,
        todayFoodLogs: todayFoodLogs ?? [],
        todayWaterLogs: todayWaterLogs ?? [],
        relevantMemories,
      })

      const contents = buildGeminiContents(historyBeforeTurn, {
        text: userText,
        imageBase64: attachedImage?.base64,
        imageMimeType: attachedImage?.mimeType,
      })

      const response = await callGemini({
        systemInstruction,
        contents,
        generationConfig: {
          temperature: 0.7,
        },
      })

      const rawReplyText =
        extractGeminiText(response) ||
        '我收到了你的消息，但这次没有生成有效文本回复，请再试一次。'

      const parsed = parseDailyFitRecordFromReply(rawReplyText)

      await addChatMessage({
        role: 'assistant',
        text: parsed.displayText,
        proposal: parsed.proposal,
        savedStatus: parsed.proposal ? 'pending' : undefined,
      })

      // 对话完成后在后台轻量提炼值得长期记住的习惯/偏好/目标（不阻塞主界面）
      void extractAndSaveMemories(userText, parsed.displayText).then(
        (savedMemories) => {
          if (savedMemories.length > 0) {
            const summary = savedMemories.map((m) => m.content).join(' / ')
            const msg = `🧠 已自动记住：${summary}`
            setMemoryToast(msg)
            window.setTimeout(() => {
              setMemoryToast((curr) => (curr === msg ? null : curr))
            }, 6000)
          }
        },
      )
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : '请求 AI 失败，请检查网络或密钥设置',
      )
    } finally {
      setIsSending(false)
    }
  }

  function handleFormSubmit(e: FormEvent) {
    e.preventDefault()
    void sendMessage()
  }

  function handleKeyDown(e: KeyboardEvent<HTMLTextAreaElement>) {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault()
      void sendMessage()
    }
  }

  async function handleClearChat() {
    setErrorMsg(null)
    await clearChatMessages()
  }

  function handleReanalyze(proposal: AiRecordProposal) {
    const summary =
      proposal.kind === 'food'
        ? proposal.items
            .map((i) => `${i.name}(${i.calories}kcal)`)
            .join('、')
        : `${proposal.typeName}(${proposal.durationMin}分钟)`

    setInputText(
      `请帮我重新分析刚才这条记录（${summary}），我补充说明一下细节：`,
    )
    textareaRef.current?.focus()
  }

  const chatList = messages ?? []

  return (
    <div className="flex flex-col space-y-4">
      {/* 顶部标题栏（防窄屏裁切） */}
      <div className="flex items-center justify-between gap-2">
        <div className="min-w-0 flex-1">
          <p className="text-xs uppercase tracking-wider text-gray-400 truncate">
            智能营养师 · {currentModel}
          </p>
          <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-white mt-0.5 truncate">
            AI 营养对话
          </h1>
        </div>

        <button
          type="button"
          onClick={() => void handleClearChat()}
          disabled={chatList.length === 0 || isSending}
          className="inline-flex shrink-0 whitespace-nowrap items-center gap-1.5 rounded-xl bg-white/5 hover:bg-white/10 disabled:opacity-40 disabled:cursor-not-allowed text-gray-300 border border-white/10 px-3 py-2 text-xs font-medium transition cursor-pointer"
        >
          <Trash2 className="w-3.5 h-3.5" />
          清空对话
        </button>
      </div>

      {/* 未配置 API Key 引导卡片 */}
      {!hasApiKey && (
        <section className="rounded-2xl bg-[#14181F] border border-[#3B82F6]/35 p-4 sm:p-5 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-start gap-3 min-w-0 flex-1">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#3B82F6]/15 text-[#3B82F6] border border-[#3B82F6]/30">
              <KeyRound className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-sm font-semibold text-white">
                尚未配置个人 Gemini API Key
              </h2>
              <p className="text-xs text-gray-400 mt-1 leading-relaxed">
                在「我的 → Gemini AI 配置」中粘贴你在 Google AI Studio 免费申请的个人密钥，即可开始图文营养问答。
              </p>
            </div>
          </div>

          {onNavigateToProfile && (
            <button
              type="button"
              onClick={onNavigateToProfile}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#34D399] hover:bg-[#10B981] text-[#090B0E] font-semibold px-4 py-2 text-xs transition cursor-pointer shrink-0"
            >
              前往配置 Key
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          )}
        </section>
      )}

      {/* 聊天消息主体区域 */}
      <section className="rounded-2xl bg-[#14181F] border border-white/10 flex flex-col overflow-hidden">
        <div className="min-h-[380px] max-h-[58vh] overflow-y-auto p-4 sm:p-5 space-y-4">
          {chatList.length === 0 ? (
            <div className="flex flex-col items-center justify-center text-center py-10 px-4">
              <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-[#34D399]/15 text-[#34D399] border border-[#34D399]/30 mb-4">
                <Sparkles className="w-7 h-7" />
              </div>
              <h2 className="text-base font-semibold text-white">
                你好！我是你的 DailyFit AI 营养师
              </h2>
              <p className="text-xs text-gray-400 mt-2 max-w-md leading-relaxed">
                我会结合你今天的饮食热量、饮水进度和个人目标来回答问题。你也可以直接拍照或上传食物图片、运动 App 总结截图让我帮你分析。
              </p>

              <div className="mt-5 flex flex-wrap justify-center gap-2 max-w-lg">
                {QUICK_PROMPTS.map((prompt) => (
                  <button
                    key={prompt}
                    type="button"
                    onClick={() => void sendMessage(prompt)}
                    disabled={isSending}
                    className="rounded-full bg-[#090B0E] hover:bg-white/10 text-xs text-gray-300 border border-white/10 hover:border-[#34D399]/40 px-3.5 py-2 transition cursor-pointer"
                  >
                    {prompt}
                  </button>
                ))}
              </div>
            </div>
          ) : (
            chatList.map((msg) => {
              const isUser = msg.role === 'user'
              return (
                <div
                  key={msg.id}
                  className={`flex items-start gap-2.5 ${
                    isUser ? 'flex-row-reverse' : 'flex-row'
                  }`}
                >
                  <div
                    className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border ${
                      isUser
                        ? 'bg-[#3B82F6]/15 text-[#3B82F6] border-[#3B82F6]/30'
                        : 'bg-[#34D399]/15 text-[#34D399] border-[#34D399]/30'
                    }`}
                  >
                    {isUser ? (
                      <User className="w-4 h-4" />
                    ) : (
                      <Sparkles className="w-4 h-4" />
                    )}
                  </div>

                  <div
                    className={`max-w-[85%] sm:max-w-[78%] min-w-0 ${
                      isUser ? '' : 'flex-1 sm:flex-initial'
                    }`}
                  >
                    <div
                      className={`rounded-2xl px-4 py-3 text-sm leading-relaxed space-y-2.5 ${
                        isUser
                          ? 'bg-[#34D399]/15 border border-[#34D399]/30 text-gray-100 rounded-tr-sm'
                          : 'bg-[#090B0E] border border-white/10 text-gray-200 rounded-tl-sm'
                      }`}
                    >
                      {msg.imageDataUrl && (
                        <img
                          src={msg.imageDataUrl}
                          alt="用户上传的图片"
                          className="max-h-56 w-auto rounded-xl border border-white/10 object-cover"
                        />
                      )}
                      {isUser ? (
                        <p className="whitespace-pre-wrap break-words">
                          {msg.text}
                        </p>
                      ) : (
                        <SimpleMarkdown text={msg.text} />
                      )}
                    </div>

                    {!isUser && msg.proposal && (
                      <AiRecordCard
                        message={msg}
                        onReanalyze={handleReanalyze}
                      />
                    )}
                  </div>
                </div>
              )
            })
          )}

          {isSending && (
            <div className="flex items-start gap-2.5">
              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-[#34D399]/15 text-[#34D399] border border-[#34D399]/30">
                <Sparkles className="w-4 h-4" />
              </div>
              <div className="inline-flex items-center gap-2 rounded-2xl rounded-tl-sm bg-[#090B0E] border border-white/10 px-4 py-3 text-xs text-gray-300">
                <Loader2 className="w-4 h-4 animate-spin text-[#34D399]" />
                <span>AI 营养师正在结合今日数据思考中...</span>
              </div>
            </div>
          )}

          <div ref={bottomRef} />
        </div>

        {/* 自动记住长期记忆轻提示胶囊 */}
        {memoryToast && (
          <div className="mx-4 mb-3 flex items-center justify-between gap-2 rounded-full bg-[#34D399]/15 border border-[#34D399]/35 px-4 py-2 text-xs font-medium text-[#34D399]">
            <span className="truncate">{memoryToast}</span>
            <button
              type="button"
              onClick={() => setMemoryToast(null)}
              aria-label="关闭记忆提示"
              className="text-[#34D399]/70 hover:text-[#34D399] shrink-0 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {/* 错误提示条 */}
        {errorMsg && (
          <div className="mx-4 mb-3 flex items-start justify-between gap-2 rounded-xl bg-red-500/15 border border-red-500/35 px-3.5 py-2.5 text-xs text-red-300">
            <div className="flex items-start gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{errorMsg}</span>
            </div>
            <button
              type="button"
              onClick={() => setErrorMsg(null)}
              aria-label="关闭错误提示"
              className="text-red-300/70 hover:text-red-200 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {/* 底部输入区 */}
        <form
          onSubmit={handleFormSubmit}
          className="border-t border-white/10 bg-[#0D1015] p-3.5 sm:p-4 space-y-3"
        >
          {/* 本地图片缩略图预览（未发送前可取消） */}
          {pendingImage && (
            <div className="flex items-center gap-3 rounded-xl bg-[#14181F] border border-white/10 p-2.5">
              <img
                src={pendingImage.dataUrl}
                alt="待发送图片预览"
                className="h-14 w-14 rounded-lg object-cover border border-white/10 shrink-0"
              />
              <div className="min-w-0 flex-1">
                <p className="text-xs font-medium text-white">
                  已就绪，点击发送后将传给 AI 识别
                </p>
                <p className="text-[11px] text-gray-400 mt-0.5 tabular-nums">
                  已自动压缩至 {pendingImage.width} × {pendingImage.height}{' '}
                  JPEG
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPendingImage(null)}
                aria-label="取消上传图片"
                className="rounded-lg p-1.5 text-gray-400 hover:text-white hover:bg-white/10 transition cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          )}

          <div className="flex items-end gap-2.5">
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              onChange={(e) => void handleSelectImage(e)}
              className="hidden"
            />

            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              disabled={isSending || isCompressing}
              aria-label="拍照或选择图片"
              title="拍照 / 选择食物或运动截图"
              className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#14181F] hover:bg-white/10 disabled:opacity-40 text-gray-300 hover:text-[#34D399] border border-white/10 transition cursor-pointer"
            >
              {isCompressing ? (
                <Loader2 className="w-5 h-5 animate-spin text-[#34D399]" />
              ) : (
                <ImagePlus className="w-5 h-5" />
              )}
            </button>

            <textarea
              ref={textareaRef}
              rows={1}
              value={inputText}
              onChange={(e) => setInputText(e.target.value)}
              onKeyDown={handleKeyDown}
              disabled={isSending}
              placeholder="输入饮食或运动描述，或上传照片..."
              aria-label="输入聊天消息"
              className="flex-1 max-h-32 min-h-[44px] resize-none overflow-y-auto rounded-xl bg-[#14181F] border border-white/10 px-3.5 py-2.5 text-sm leading-snug text-white placeholder-gray-500 focus:outline-none focus:border-[#34D399]"
            />

            <button
              type="submit"
              disabled={
                isSending ||
                isCompressing ||
                (!inputText.trim() && !pendingImage)
              }
              aria-label="发送消息"
              className="inline-flex h-11 items-center justify-center gap-1.5 rounded-xl bg-[#34D399] hover:bg-[#10B981] disabled:opacity-40 disabled:cursor-not-allowed text-[#090B0E] font-semibold px-4 text-sm transition cursor-pointer shrink-0"
            >
              <Send className="w-4 h-4" />
              <span className="hidden sm:inline">发送</span>
            </button>
          </div>
        </form>
      </section>
    </div>
  )
}

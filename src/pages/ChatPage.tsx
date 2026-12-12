import { Sparkles } from 'lucide-react'

export function ChatPage() {
  return (
    <div className="space-y-6">
      <div>
        <p className="text-xs uppercase tracking-wider text-gray-400">
          智能营养助手
        </p>
        <h1 className="text-2xl font-bold tracking-tight text-white mt-1">
          AI 营养对话
        </h1>
      </div>

      <section className="rounded-2xl bg-[#14181F] border border-white/10 p-8 text-center">
        <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-[#34D399]/15 text-[#34D399] border border-[#34D399]/30 mb-4">
          <Sparkles className="w-7 h-7" />
        </div>
        <span className="inline-flex items-center rounded-full bg-[#3B82F6]/15 px-3 py-1 text-xs font-medium text-[#3B82F6] border border-[#3B82F6]/30 mb-3">
          即将上线
        </span>
        <h2 className="text-lg font-semibold text-white">
          AI 营养识别与建议功能预留页
        </h2>
        <p className="text-sm text-gray-400 mt-2 max-w-md mx-auto leading-relaxed">
          后续阶段将在这里接入 AI 食物热量识别、语音/文字记餐以及个性化饮食记忆分析。目前你可以先在「饮食」页面手动记录或使用常用食物一键记餐。
        </p>
      </section>
    </div>
  )
}

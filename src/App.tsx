import { useEffect } from 'react'
import { Activity } from 'lucide-react'
import { ensureInitialData } from './db/dailyfitDb'

function App() {
  useEffect(() => {
    void ensureInitialData().catch((error) => {
      console.error('初始化 DailyFit 本地数据库失败:', error)
    })
  }, [])

  return (
    <main className="min-h-screen bg-[#090B0E] text-gray-100 flex items-center justify-center p-6">
      <div className="w-full max-w-md rounded-2xl bg-[#14181F] border border-white/10 p-8 shadow-2xl">
        <div className="flex items-center justify-between gap-4 mb-6">
          <div className="flex items-center justify-center w-11 h-11 rounded-xl bg-[#34D399]/15 text-[#34D399] border border-[#34D399]/30">
            <Activity className="w-6 h-6" />
          </div>
          <span className="inline-flex items-center rounded-full bg-[#3B82F6]/15 px-3 py-1 text-xs font-medium text-[#3B82F6] border border-[#3B82F6]/30">
            Tailwind v4 · Lucide Ready
          </span>
        </div>

        <h1 className="text-2xl font-bold tracking-tight text-[#34D399] mb-2">
          DailyFit 样式验证页
        </h1>
        <p className="text-sm text-gray-400 leading-relaxed">
          深色科技风基础样式与图标库已就绪。如果你看到深黑背景、深灰卡片、柔和荧光绿标题、蓝色标签与脉搏图标，说明 Tailwind CSS 与 lucide-react 均已正常生效。
        </p>

        <div className="mt-6 grid grid-cols-2 gap-3 text-xs">
          <div className="flex items-center gap-2 rounded-lg bg-[#090B0E] px-3 py-2 border border-white/5">
            <span className="h-2.5 w-2.5 rounded-full bg-[#34D399]" />
            <span className="text-gray-300">主色 #34D399</span>
          </div>
          <div className="flex items-center gap-2 rounded-lg bg-[#090B0E] px-3 py-2 border border-white/5">
            <span className="h-2.5 w-2.5 rounded-full bg-[#3B82F6]" />
            <span className="text-gray-300">辅助色 #3B82F6</span>
          </div>
        </div>
      </div>
    </main>
  )
}

export default App

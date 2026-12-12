import { useEffect, useState } from 'react'
import { Activity, LayoutDashboard, TrendingUp } from 'lucide-react'
import { ensureInitialData } from './db/dailyfitDb'
import { DashboardPage } from './pages/DashboardPage'
import { ProgressPage } from './pages/ProgressPage'

type ActiveTab = 'dashboard' | 'progress'

function App() {
  const [activeTab, setActiveTab] = useState<ActiveTab>('dashboard')

  useEffect(() => {
    void ensureInitialData().catch((error) => {
      console.error('初始化 DailyFit 本地数据库失败:', error)
    })
  }, [])

  return (
    <div className="min-h-screen bg-[#090B0E] text-gray-100">
      <header className="sticky top-0 z-20 border-b border-white/10 bg-[#090B0E]/90 backdrop-blur">
        <div className="mx-auto flex max-w-4xl items-center justify-between px-4 sm:px-6 h-16">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#34D399]/15 text-[#34D399] border border-[#34D399]/30">
              <Activity className="w-5 h-5" />
            </div>
            <span className="text-lg font-bold tracking-tight text-white">
              Daily<span className="text-[#34D399]">Fit</span>
            </span>
          </div>

          <nav className="flex items-center gap-1.5 rounded-xl bg-[#14181F] p-1 border border-white/10">
            <button
              type="button"
              onClick={() => setActiveTab('dashboard')}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-sm font-medium transition cursor-pointer ${
                activeTab === 'dashboard'
                  ? 'bg-[#34D399]/20 text-[#34D399] border border-[#34D399]/35'
                  : 'text-gray-400 hover:text-gray-200 border border-transparent'
              }`}
            >
              <LayoutDashboard className="w-4 h-4" />
              首页
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('progress')}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-sm font-medium transition cursor-pointer ${
                activeTab === 'progress'
                  ? 'bg-[#34D399]/20 text-[#34D399] border border-[#34D399]/35'
                  : 'text-gray-400 hover:text-gray-200 border border-transparent'
              }`}
            >
              <TrendingUp className="w-4 h-4" />
              趋势
            </button>
          </nav>
        </div>
      </header>

      <main className="mx-auto max-w-4xl px-4 sm:px-6 py-8">
        {activeTab === 'dashboard' ? (
          <DashboardPage
            onNavigateToProgress={() => setActiveTab('progress')}
          />
        ) : (
          <ProgressPage />
        )}
      </main>
    </div>
  )
}

export default App

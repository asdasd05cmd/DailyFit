import type { ReactNode } from 'react'
import {
  Activity,
  LayoutDashboard,
  Sparkles,
  TrendingUp,
  User,
  Utensils,
} from 'lucide-react'

export type NavTab = 'dashboard' | 'chat' | 'nutrition' | 'progress' | 'profile'

interface NavItem {
  id: NavTab
  label: string
  icon: typeof LayoutDashboard
}

const NAV_ITEMS: NavItem[] = [
  { id: 'dashboard', label: '首页', icon: LayoutDashboard },
  { id: 'chat', label: 'AI 营养', icon: Sparkles },
  { id: 'nutrition', label: '饮食', icon: Utensils },
  { id: 'progress', label: '趋势', icon: TrendingUp },
  { id: 'profile', label: '我的', icon: User },
]

interface LayoutProps {
  activeTab: NavTab
  onTabChange: (tab: NavTab) => void
  children: ReactNode
}

export function Layout({ activeTab, onTabChange, children }: LayoutProps) {
  return (
    <div className="min-h-screen bg-[#090B0E] text-gray-100">
      {/* 电脑端左侧固定边栏 */}
      <aside className="hidden md:flex md:flex-col md:fixed md:inset-y-0 md:left-0 md:w-60 bg-[#0D1015] border-r border-white/10 z-30">
        <div className="flex items-center gap-3 px-5 h-16 border-b border-white/10">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#34D399]/15 text-[#34D399] border border-[#34D399]/30">
            <Activity className="w-5 h-5" />
          </div>
          <div>
            <span className="text-lg font-bold tracking-tight text-white">
              Daily<span className="text-[#34D399]">Fit</span>
            </span>
            <p className="text-[11px] text-gray-500 leading-none mt-0.5">
              个人健康管理
            </p>
          </div>
        </div>

        <nav className="flex-1 px-3 py-4 space-y-1.5" aria-label="主导航">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon
            const isActive = activeTab === item.id
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onTabChange(item.id)}
                className={`w-full flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium transition cursor-pointer ${
                  isActive
                    ? 'bg-[#34D399]/15 text-[#34D399] border border-[#34D399]/30'
                    : 'text-gray-400 hover:text-gray-200 hover:bg-white/5 border border-transparent'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span>{item.label}</span>
              </button>
            )
          })}
        </nav>

        <div className="p-4 border-t border-white/10">
          <div className="rounded-xl bg-[#14181F] border border-white/5 px-3 py-2.5">
            <p className="text-xs font-medium text-[#3B82F6]">本地隐私存储</p>
            <p className="text-[11px] text-gray-500 mt-0.5">
              数据实时保存在本机浏览器
            </p>
          </div>
        </div>
      </aside>

      {/* 手机端顶部品牌栏 */}
      <header className="md:hidden sticky top-0 z-20 flex items-center justify-between px-4 h-14 bg-[#090B0E]/90 backdrop-blur border-b border-white/10">
        <div className="flex items-center gap-2">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#34D399]/15 text-[#34D399] border border-[#34D399]/30">
            <Activity className="w-4 h-4" />
          </div>
          <span className="text-base font-bold tracking-tight text-white">
            Daily<span className="text-[#34D399]">Fit</span>
          </span>
        </div>
        <span className="rounded-full bg-[#3B82F6]/15 px-2.5 py-0.5 text-[11px] font-medium text-[#3B82F6] border border-[#3B82F6]/30">
          本地同步
        </span>
      </header>

      {/* 主内容区域 */}
      <main className="md:pl-60">
        <div className="mx-auto max-w-4xl px-4 sm:px-6 py-6 md:py-8 pb-24 md:pb-10">
          {children}
        </div>
      </main>

      {/* 手机端底部固定 5-Tab 导航栏（适配安全区） */}
      <nav
        aria-label="底部导航"
        className="md:hidden fixed bottom-0 inset-x-0 z-30 bg-[#0D1015]/95 backdrop-blur border-t border-white/10 pb-[env(safe-area-inset-bottom)]"
      >
        <div className="grid grid-cols-5 h-16">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon
            const isActive = activeTab === item.id
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onTabChange(item.id)}
                className={`flex flex-col items-center justify-center gap-1 text-[11px] font-medium transition cursor-pointer ${
                  isActive ? 'text-[#34D399]' : 'text-gray-400 hover:text-gray-200'
                }`}
              >
                <Icon className="w-5 h-5" />
                <span>{item.label}</span>
              </button>
            )
          })}
        </div>
      </nav>
    </div>
  )
}

import { useEffect, useState } from 'react'
import { Layout, type NavTab } from './components/Layout'
import { ensureInitialData } from './db/dailyfitDb'
import { ChatPage } from './pages/ChatPage'
import { DashboardPage } from './pages/DashboardPage'
import { NutritionPage } from './pages/NutritionPage'
import { ProfilePage } from './pages/ProfilePage'
import { ProgressPage } from './pages/ProgressPage'

function App() {
  const [activeTab, setActiveTab] = useState<NavTab>('dashboard')

  useEffect(() => {
    void ensureInitialData().catch((error) => {
      console.error('初始化 DailyFit 本地数据库失败:', error)
    })
  }, [])

  return (
    <Layout activeTab={activeTab} onTabChange={setActiveTab}>
      {activeTab === 'dashboard' && (
        <DashboardPage
          onNavigateToProgress={() => setActiveTab('progress')}
          onNavigateToNutrition={() => setActiveTab('nutrition')}
        />
      )}
      {activeTab === 'chat' && (
        <ChatPage onNavigateToProfile={() => setActiveTab('profile')} />
      )}
      {activeTab === 'nutrition' && <NutritionPage />}
      {activeTab === 'progress' && <ProgressPage />}
      {activeTab === 'profile' && <ProfilePage />}
    </Layout>
  )
}

export default App

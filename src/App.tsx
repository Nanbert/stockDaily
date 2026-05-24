import { HashRouter as Router, Routes, Route } from 'react-router-dom'
import { ConfigProvider } from 'antd'
import zhCN from 'antd/locale/zh_CN'
import { useEffect } from 'react'
import Layout from '@/components/layout'
import Dashboard from '@/pages/Dashboard'
import TradeList from '@/pages/TradeList'
import PositionList from '@/pages/PositionList'
import Statistics from '@/pages/Statistics'
import TAnalysis from '@/pages/TAnalysis'
import SignalTracker from '@/pages/SignalTracker'
import Settings from '@/pages/Settings'
import ClosedTradeList from '@/pages/ClosedTradeList'
import ClosedTradeDetail from '@/pages/ClosedTradeDetail'
import TradeJournal from '@/pages/TradeJournal'
import StrategyScreener from '@/pages/StrategyScreener'
import FarmPage from '@/pages/FarmPage'
import DisciplinePage from '@/pages/DisciplinePage'
import TMonitorWidget from '@/components/TMonitorWidget'
import DisciplineGuard from '@/components/DisciplineGuard'
import { useGameSettings } from '@/store/gameSettingsStore'

function App() {
  const tBirdEnabled = useGameSettings(s => s.tBirdEnabled)
  const settingsLoaded = useGameSettings(s => s.loaded)
  const loadSettings = useGameSettings(s => s.load)

  useEffect(() => {
    if (!settingsLoaded) {
      loadSettings()
    }
  }, [settingsLoaded, loadSettings])

  return (
    <ConfigProvider locale={zhCN} theme={{ token: { colorPrimary: '#1890ff' } }}>
      <Router>
        <Layout>
          <DisciplineGuard>
            <Routes>
              <Route path="/" element={<Dashboard />} />
              <Route path="/trades" element={<TradeList />} />
              <Route path="/positions" element={<PositionList />} />
              <Route path="/closed-trades" element={<ClosedTradeList />} />
              <Route path="/closed-trades/:id" element={<ClosedTradeDetail />} />
              <Route path="/statistics" element={<Statistics />} />
              <Route path="/t-analysis" element={<TAnalysis />} />
              <Route path="/signals" element={<SignalTracker />} />
              <Route path="/journal" element={<TradeJournal />} />
              <Route path="/strategy-screener" element={<StrategyScreener />} />
              <Route path="/farm" element={<FarmPage />} />
              <Route path="/discipline" element={<DisciplinePage />} />
              <Route path="/settings" element={<Settings />} />
            </Routes>
          </DisciplineGuard>
        </Layout>
        {tBirdEnabled && <TMonitorWidget />}
      </Router>
    </ConfigProvider>
  )
}

export default App

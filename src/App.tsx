import { HashRouter as Router, Routes, Route } from 'react-router-dom'
import { ConfigProvider } from 'antd'
import zhCN from 'antd/locale/zh_CN'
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
import StopLossLab from '@/pages/StopLossLab'
import StrategyScreener from '@/pages/StrategyScreener'

function App() {
  return (
    <ConfigProvider locale={zhCN} theme={{ token: { colorPrimary: '#1890ff' } }}>
      <Router>
        <Layout>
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
            <Route path="/stop-loss-lab" element={<StopLossLab />} />
            <Route path="/strategy-screener" element={<StrategyScreener />} />
            <Route path="/settings" element={<Settings />} />
          </Routes>
        </Layout>
      </Router>
    </ConfigProvider>
  )
}

export default App

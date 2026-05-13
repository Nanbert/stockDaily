import { useState, useEffect } from 'react'
import { Layout, Menu, theme, Button, message, Badge } from 'antd'
import { useNavigate, useLocation } from 'react-router-dom'
import {
  DashboardOutlined,
  TransactionOutlined,
  BarChartOutlined,
  LineChartOutlined,
  ThunderboltOutlined,
  SettingOutlined,
  CheckCircleOutlined,
  FileTextOutlined,
  SafetyOutlined,
  ReloadOutlined,
  FundProjectionScreenOutlined,
  GoldOutlined,
} from '@ant-design/icons'
import { stockPriceApi, positionApi, tradeSetApi, stopLossApi } from '@/api'
import dayjs from 'dayjs'

const { Sider, Content } = Layout

interface Props {
  children: React.ReactNode
}

interface PositionInfo {
  stock_code: string
  stock_name: string
  current_price: number | null
  updated_at: string
}

export default function AppLayout({ children }: Props) {
  const [collapsed, setCollapsed] = useState(false)
  const [refreshing, setRefreshing] = useState(false)
  const [positions, setPositions] = useState<PositionInfo[]>([])
  const [currentTime, setCurrentTime] = useState(dayjs())
  const [pendingCount, setPendingCount] = useState(0)
  const [stopLossTriggeredCount, setStopLossTriggeredCount] = useState(0)
  const navigate = useNavigate()
  const location = useLocation()
  const {
    token: { colorBgContainer },
  } = theme.useToken()

  const siderWidth = collapsed ? 80 : 200

  // 更新当前时间
  useEffect(() => {
    const timer = setInterval(() => {
      setCurrentTime(dayjs())
    }, 60000)
    return () => clearInterval(timer)
  }, [])

  // 加载持仓数据
  const loadPositions = async () => {
    try {
      const data = await positionApi.getPositions()
      setPositions(data || [])
    } catch (e) {
      console.error('加载持仓失败:', e)
    }
  }

  useEffect(() => {
    loadPositions()
  }, [])

  // 加载止损触发数量（用默认安全区算法，与止损监控页默认一致）
  const loadStopLossTriggered = async () => {
    try {
      const advices = await stopLossApi.getAllPositionStopLoss({ algorithm: 'safety_zone' })
      const count = (advices || []).filter(a => a.is_triggered).length
      setStopLossTriggeredCount(count)
    } catch (e) {
      console.error('加载止损触发状态失败:', e)
    }
  }

  // 止损告警轮询：交易时间内每 10 分钟刷新；页面回到可见时立即刷新；价格手动刷新后也会重算
  useEffect(() => {
    loadStopLossTriggered()

    const timer = setInterval(() => {
      if (isTradingHours()) loadStopLossTriggered()
    }, 600000)

    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        loadStopLossTriggered()
      }
    }
    document.addEventListener('visibilitychange', handleVisibilityChange)

    return () => {
      clearInterval(timer)
      document.removeEventListener('visibilitychange', handleVisibilityChange)
    }
  }, [])

  // 判断是否在交易时间内（9:30 - 15:00）
  const isTradingHours = () => {
    const now = dayjs()
    const hour = now.hour()
    const minute = now.minute()
    const timeInMinutes = hour * 60 + minute
    // 9:30 - 11:30 和 13:00 - 15:00
    const isMorning = timeInMinutes >= 9 * 60 + 30 && timeInMinutes <= 11 * 60 + 30
    const isAfternoon = timeInMinutes >= 13 * 60 && timeInMinutes <= 15 * 60
    return isMorning || isAfternoon
  }

  // 加载今日未研判数量（4个盘口分析算法）
  const loadPendingCount = async () => {
    // 非交易时间不刷新，避免不必要的请求
    if (!isTradingHours()) return

    try {
      const status = await tradeSetApi.getMarketAnalysisPendingStatus(dayjs().format('YYYY-MM-DD'))
      // 计算未确认的信号总数
      const unconfirmedCount = status.filter(s => !s.isConfirmed).length
      setPendingCount(unconfirmedCount)
    } catch (e) {
      console.error('加载未研判数量失败:', e)
    }
  }

  // 优化轮询策略：
  // 1. 只在交易时间内（9:30 - 15:00）进行轮询
  // 2. 页面获得焦点时刷新数据（用户回来后立即获取最新状态）
  // 3. 延长轮询间隔，减少服务器压力
  useEffect(() => {
    loadPendingCount()

    // 每10分钟刷新一次（仅在交易时间内实际执行）
    const timer = setInterval(loadPendingCount, 600000)

    // 页面获得焦点时刷新
    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        loadPendingCount()
      }
    }
    document.addEventListener('visibilitychange', handleVisibilityChange)

    return () => {
      clearInterval(timer)
      document.removeEventListener('visibilitychange', handleVisibilityChange)
    }
  }, [])

  const handleRefreshPrices = async () => {
    if (refreshing) return
    setRefreshing(true)
    try {
      const count = await stockPriceApi.refreshAllPrices()
      await loadPositions()
      await loadStopLossTriggered()
      message.success(`已刷新 ${count} 只股票的最新价格`)
    } catch (e: any) {
      message.error('刷新价格失败: ' + e)
    } finally {
      setRefreshing(false)
    }
  }

  // 动态菜单项
  const menuItems = [
    {
      key: '/',
      icon: <DashboardOutlined />,
      label: '仪表盘',
    },
    {
      key: '/trades',
      icon: <TransactionOutlined />,
      label: '交易记录',
    },
    {
      key: '/positions',
      icon: stopLossTriggeredCount > 0 ? (
        <Badge dot offset={[-2, 2]}>
          <SafetyOutlined style={{ color: '#ff4d4f' }} />
        </Badge>
      ) : (
        <SafetyOutlined />
      ),
      label: (
        <Badge count={stopLossTriggeredCount} size="small" offset={[6, 0]}>
          <span style={{ color: location.pathname === '/positions' ? '#fff' : 'rgba(255,255,255,0.65)' }}>
            止损监控
          </span>
        </Badge>
      ),
    },
    {
      key: '/closed-trades',
      icon: <CheckCircleOutlined />,
      label: '完整交易',
    },
    {
      key: '/statistics',
      icon: <BarChartOutlined />,
      label: '统计分析',
    },
    {
      key: '/t-analysis',
      icon: <LineChartOutlined />,
      label: '做T分析',
    },
    {
      key: '/signals',
      icon: <ThunderboltOutlined />,
      label: (
        <Badge count={pendingCount} size="small" offset={[6, 0]}>
          <span style={{ color: location.pathname === '/signals' ? '#fff' : 'rgba(255,255,255,0.65)' }}>信号与风险</span>
        </Badge>
      ),
    },
    {
      key: '/journal',
      icon: <FileTextOutlined />,
      label: '交易日志',
    },
    {
      key: '/strategy-screener',
      icon: <FundProjectionScreenOutlined />,
      label: '策略选股',
    },
    {
      key: '/farm',
      icon: <GoldOutlined />,
      label: '🌳 投资农场',
    },
    {
      key: '/settings',
      icon: <SettingOutlined />,
      label: '设置',
    },
  ]

  return (
    <Layout style={{ minHeight: '100vh' }}>
      <Sider
        collapsible
        collapsed={collapsed}
        onCollapse={setCollapsed}
        theme="dark"
        style={{
          position: 'fixed',
          left: 0,
          top: 0,
          height: '100vh',
          zIndex: 1000,
          overflowY: 'auto',
          display: 'flex',
          flexDirection: 'column',
        }}
        width={200}
        collapsedWidth={80}
      >
        <div
          style={{
            height: 64,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            color: 'white',
            fontSize: collapsed ? 14 : 18,
            fontWeight: 'bold',
            flexShrink: 0,
          }}
        >
          {collapsed ? 'SD' : 'Stock Daily'}
        </div>
        <Menu
          theme="dark"
          mode="inline"
          selectedKeys={[location.pathname]}
          items={menuItems}
          onClick={({ key }) => navigate(key)}
          style={{ flex: 1, border: 'none' }}
        />
        {/* 底部持仓信息面板 */}
        <div
          style={{
            borderTop: '1px solid rgba(255,255,255,0.1)',
            flexShrink: 0,
          }}
        >
          {collapsed ? (
            // 折叠状态：只显示时间和刷新按钮
            <div style={{ padding: '12px', textAlign: 'center' }}>
              <div style={{ color: 'rgba(255,255,255,0.65)', fontSize: '11px', marginBottom: '8px' }}>
                {currentTime.format('HH:mm')}
              </div>
              <Button
                type="text"
                icon={<ReloadOutlined spin={refreshing} />}
                onClick={handleRefreshPrices}
                style={{ color: 'rgba(255,255,255,0.85)' }}
              />
            </div>
          ) : (
            // 展开状态：显示日期、持仓列表、刷新按钮
            <>
              {/* 日期时间 */}
              <div style={{ padding: '8px 12px 8px' }}>
                <div style={{ color: 'rgba(255,255,255,0.85)', fontSize: '13px', fontWeight: 'bold' }}>
                  {currentTime.format('YYYY-MM-DD')}
                </div>
                <div style={{ color: 'rgba(255,255,255,0.45)', fontSize: '11px' }}>
                  {currentTime.format('HH:mm')}
                </div>
              </div>

              {/* 持仓价格列表 */}
              <div style={{ padding: '0 12px', maxHeight: '120px', overflowY: 'auto' }}>
                {positions.length > 0 ? (
                  positions.map((p, idx) => (
                    <div key={idx} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '4px 0', fontSize: '11px' }}>
                      <span style={{ color: 'rgba(255,255,255,0.65)', flex: 1, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                        {p.stock_name}
                      </span>
                      <span style={{ color: p.current_price && p.current_price > 0 ? '#52c41a' : 'rgba(255,255,255,0.45)', fontWeight: 'bold', marginLeft: '8px' }}>
                        {p.current_price ? p.current_price.toFixed(2) : '--'}
                      </span>
                      <span style={{ color: 'rgba(255,255,255,0.35)', marginLeft: '8px' }}>
                        {dayjs(p.updated_at).add(8, 'hour').format('MM-DD HH:mm')}
                      </span>
                    </div>
                  ))
                ) : (
                  <div style={{ color: 'rgba(255,255,255,0.45)', fontSize: '11px', padding: '8px 0' }}>
                    暂无持仓
                  </div>
                )}
              </div>

              {/* 刷新按钮 */}
              <div style={{ padding: '8px 12px 12px' }}>
                <Button
                  type="text"
                  icon={<ReloadOutlined spin={refreshing} />}
                  onClick={handleRefreshPrices}
                  block
                  style={{
                    color: 'rgba(255,255,255,0.65)',
                    height: '28px',
                    fontSize: '12px',
                  }}
                >
                  刷新价格
                </Button>
              </div>
            </>
          )}
        </div>
      </Sider>
      <Layout style={{ marginLeft: siderWidth, transition: 'margin-left 0.2s' }}>
        <Content
          style={{
            margin: '24px 16px',
            padding: 24,
            minHeight: 280,
            background: colorBgContainer,
            overflow: 'auto',
          }}
        >
          {children}
        </Content>
      </Layout>
    </Layout>
  )
}

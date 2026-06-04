import { useState, useEffect, useRef, useCallback } from 'react'
import { Card, Tag, Badge, Button, message, Tooltip, Modal, InputNumber } from 'antd'
import { ClearOutlined } from '@ant-design/icons'
import { isPermissionGranted, requestPermission, sendNotification } from '@tauri-apps/plugin-notification'
import { listen } from '@tauri-apps/api/event'
import { gameApi, TMonitorSignal, TMonitorState, TMonitorType, quoteApi } from '@/api'
import TMonitorIcon from './TMonitorIcon'
import { usePriceStore } from '@/stores'

interface TMonitorPromptEvent {
  stock_code: string
  stock_name: string
  price: number
  quantity: number
  trade_date: string
}

const REFRESH_INTERVAL = 12 * 1000 // 12秒刷新一次
const EDGE_THRESHOLD = 50 // 距离边缘多少像素开始吸附
const HIDE_OFFSET = -12 // 上下隐藏时缩进多少像素
// 左右贴边时，SVG 容器宽 size(56) 但旋转 90° 后视觉宽度是 size*0.55(~31)，
// 盒子右侧会有约 (56-31)/2 ≈ 12.6 的空白，加上外层 padding 8，需要额外补偿
const HIDE_OFFSET_HORIZONTAL = -28

export default function TMonitorWidget() {
  const [isOpen, setIsOpen] = useState(false)
  const [signals, setSignals] = useState<TMonitorSignal[]>([])
  const [monitoringStocks, setMonitoringStocks] = useState<TMonitorState[]>([])
  const monitoringStocksRef = useRef(monitoringStocks)
  useEffect(() => { monitoringStocksRef.current = monitoringStocks }, [monitoringStocks])
  const [isRefreshing, setIsRefreshing] = useState(false)
  const [position, setPosition] = useState({ x: 20, y: 100 })
  const [isDragging, setIsDragging] = useState(false)
  const [edgeMode, setEdgeMode] = useState<'none' | 'left' | 'right' | 'top' | 'bottom'>('none')
  const [isHovering, setIsHovering] = useState(false)
  const dragStartRef = useRef({ x: 0, y: 0 })
  const scrollGuardRef = useRef(false)
  const hideTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const prices = usePriceStore(s => s.prices)

  // Quote 气泡展示
  const [showingQuote, setShowingQuote] = useState<string | null>(null)
  const quoteTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  // T 仔做T提示气泡状态
  const [pendingPrompt, setPendingPrompt] = useState<TMonitorPromptEvent | null>(null)
  const promptDismissTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  // 发送系统通知
  const notify = useCallback(async (title: string, body: string) => {
    let granted = await isPermissionGranted()
    if (!granted) {
      const perm = await requestPermission()
      granted = perm === 'granted'
    }
    if (granted) {
      sendNotification({ title, body })
    }
  }, [])

  // 确认开始做T监控
  const handlePromptYes = useCallback(async () => {
    if (!pendingPrompt) return
    if (promptDismissTimerRef.current) {
      clearTimeout(promptDismissTimerRef.current)
      promptDismissTimerRef.current = null
    }
    try {
      await gameApi.tMonitorStart({
        stockCode: pendingPrompt.stock_code,
        stockName: pendingPrompt.stock_name,
        monitorType: TMonitorType.IntraDay,
        buyPrice: pendingPrompt.price,
        buyQuantity: pendingPrompt.quantity,
      })
      message.success(`已开始监控 ${pendingPrompt.stock_name}`)
      setPendingPrompt(null)
      const stocks = await gameApi.tMonitorGetMonitoringStocks()
      setMonitoringStocks(stocks)
    } catch (e: any) {
      message.error('开始监控失败: ' + e)
    }
  }, [pendingPrompt])

  // 拒绝做T监控
  const handlePromptNo = useCallback(() => {
    if (promptDismissTimerRef.current) {
      clearTimeout(promptDismissTimerRef.current)
      promptDismissTimerRef.current = null
    }
    setPendingPrompt(null)
  }, [])

  // 监听买入操作，弹出 T 仔气泡提示
  useEffect(() => {
    let unlistenFn: (() => void) | null = null;
    listen<TMonitorPromptEvent>('t-monitor-prompt', (event) => {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const trade = (event as any).payload as TMonitorPromptEvent
      // 已在监控中则不再提示
      if (monitoringStocksRef.current.some(s => s.stock_code === trade.stock_code)) return
      // 清除之前的定时器
      if (promptDismissTimerRef.current) clearTimeout(promptDismissTimerRef.current)
      setPendingPrompt(trade)
      // 6秒后自动消失
      promptDismissTimerRef.current = setTimeout(() => setPendingPrompt(null), 6000)
    }).then(fn => { unlistenFn = fn });
    return () => { unlistenFn?.(); };
  }, [])

  // 确认卖出
  const handleConfirmSell = useCallback(async (stock: TMonitorState, sellPrice: number) => {
    try {
      const result = await gameApi.tMonitorConfirmSell(stock.stock_code, sellPrice)

      // 仅当 peak_profit > final_profit 且 peak_profit > 0 时记录"后悔"
      if (result.peak_profit > 0 && result.peak_profit > result.profit) {
        const regretAmount = result.peak_profit - result.profit
        await gameApi.createTRegret({
          stock_code: result.stock_code,
          stock_name: result.stock_name,
          peak_profit: result.peak_profit,
          peak_profit_rate: result.peak_profit_rate,
          final_profit: result.profit,
          regret_amount: regretAmount,
          peak_time: result.buy_time,
          sell_time: result.sell_time,
        })
        message.warning(`📝 已记录后悔：本次少赚 ¥${regretAmount.toFixed(0)}`)
      } else {
        message.success(`✅ 卖出确认：本次盈利 ¥${result.profit.toFixed(0)}`)
      }

      // 刷新监控列表
      const stocks = await gameApi.tMonitorGetMonitoringStocks()
      setMonitoringStocks(stocks)
    } catch (e: any) {
      message.error('卖出确认失败: ' + e)
    }
  }, [])

  // 检测边缘状态
  const checkEdge = useCallback((x: number, y: number) => {
    const windowWidth = window.innerWidth
    const windowHeight = window.innerHeight

    // 检测到最近的边缘
    const distLeft = x
    const distRight = windowWidth - x - 50
    const distTop = y
    const distBottom = windowHeight - y - 50

    const minDist = Math.min(distLeft, distRight, distTop, distBottom)

    if (minDist > EDGE_THRESHOLD) return 'none' as const

    if (minDist === distLeft) return 'left' as const
    if (minDist === distRight) return 'right' as const
    if (minDist === distTop) return 'top' as const
    return 'bottom' as const
  }, [])

  // 加载初始数据
  const loadData = async () => {
    try {
      const [newSignals, stocks] = await Promise.all([
        gameApi.tMonitorGetUnreadSignals(),
        gameApi.tMonitorGetMonitoringStocks(),
      ])
      if (newSignals.length > 0) {
        setSignals(prev => [...prev, ...newSignals])
        message.info(`T 仔：收到 ${newSignals.length} 个新信号`)
        // 仅对 Warning 和 Critical 级别推系统通知
        newSignals
          .filter(s => s.level === 'Warning' || s.level === 'Critical')
          .forEach(s => {
            const title = s.level === 'Critical' ? '🔥 T 仔打脸警报' : '🟡 T 仔吐槽提醒'
            notify(title, `${s.stock_name}: ${s.message}`)
          })
      }
      setMonitoringStocks(stocks)
    } catch (e) {
      console.error('加载 T 仔监控数据失败:', e)
    }
  }

  // 初始加载监控状态（用于 T 仔图标动画切换）
  // 慢轮询：即使面板关闭，也定期检查监控状态以更新图标动画
  useEffect(() => {
    gameApi.tMonitorGetMonitoringStocks().then(setMonitoringStocks)

    const slowTimer = setInterval(() => {
      if (!isOpen) {
        gameApi.tMonitorGetMonitoringStocks().then(setMonitoringStocks)
      }
    }, 3000) // 每3秒检查一次

    return () => clearInterval(slowTimer)
  }, [isOpen])

  // 定时刷新价格（面板打开时）
  useEffect(() => {
    if (!isOpen) return

    loadData()

    const timer = setInterval(async () => {
      try {
        setIsRefreshing(true)
        const newSignals = await gameApi.tMonitorRefreshPrices()
        if (newSignals.length > 0) {
          setSignals(prev => [...prev, ...newSignals])
          message.info(`T 仔：收到 ${newSignals.length} 个新信号`)
          // 仅对 Warning 和 Critical 级别推系统通知
          newSignals
            .filter(s => s.level === 'Warning' || s.level === 'Critical')
            .forEach(s => {
              const title = s.level === 'Critical' ? '🔥 T 仔打脸警报' : '🟡 T 仔吐槽提醒'
              notify(title, `${s.stock_name}: ${s.message}`)
            })
        }
        const stocks = await gameApi.tMonitorGetMonitoringStocks()
        setMonitoringStocks(stocks)
      } catch (e) {
        console.error('刷新价格失败:', e)
      } finally {
        setIsRefreshing(false)
      }
    }, REFRESH_INTERVAL)

    return () => clearInterval(timer)
  }, [isOpen, notify])

  // 鼠标拖动
  const handleMouseDown = (e: React.MouseEvent) => {
    e.preventDefault() // 阻止默认拖拽和选区行为
    setIsDragging(true)
    dragStartRef.current = {
      x: e.clientX - position.x,
      y: e.clientY - position.y,
    }
  }

  // 拖动期间禁用整个页面的文本选择，避免误选页面元素
  useEffect(() => {
    if (!isDragging) return
    const prevUserSelect = document.body.style.userSelect
    const prevCursor = document.body.style.cursor
    document.body.style.userSelect = 'none'
    document.body.style.cursor = 'grabbing'
    return () => {
      document.body.style.userSelect = prevUserSelect
      document.body.style.cursor = prevCursor
    }
  }, [isDragging])

  const handleMouseMove = useCallback((e: MouseEvent) => {
    if (!isDragging) return
    const newX = e.clientX - dragStartRef.current.x
    const newY = e.clientY - dragStartRef.current.y
    // 限制范围，保持至少 30px 可见，避免完全拖出屏幕
    // 右边界额外增加 40px 保护，避免与滚动条冲突
    const clampedX = Math.max(-26, Math.min(newX, window.innerWidth - 70))
    const clampedY = Math.max(-26, Math.min(newY, window.innerHeight - 30))
    setPosition({ x: clampedX, y: clampedY })
  }, [isDragging])

  const handleMouseUp = useCallback(() => {
    if (isDragging) {
      setIsDragging(false)
      // 拖到边缘时，延迟检测隐藏
      setTimeout(() => {
        if (!isHovering && !scrollGuardRef.current) {
          setEdgeMode(checkEdge(position.x, position.y))
        }
      }, 100)
    }
  }, [isDragging, position.x, position.y, isHovering, checkEdge])

  // 双击打开面板（防止拖拽误触发）
  const handleDoubleClick = () => {
    if (!isDragging) {
      setIsOpen(true)
    }
  }

  // 智能计算面板展开位置，避免超出屏幕边界
  const getPanelPosition = () => {
    const PANEL_WIDTH = 320
    const PANEL_HEIGHT = 520
    const PADDING = 10

    let left = position.x
    let top = position.y

    // 水平方向：如果右边空间不够，改为向左展开
    if (position.x + PANEL_WIDTH + PADDING > window.innerWidth) {
      left = position.x + 56 - PANEL_WIDTH // 从图标右侧向左展开
    }

    // 垂直方向：如果下方空间不够，改为向上展开
    if (position.y + PANEL_HEIGHT + PADDING > window.innerHeight) {
      top = position.y + 56 - PANEL_HEIGHT // 从图标底部向上展开
    }

    // 边界保护：确保面板不会超出左/上边界
    left = Math.max(PADDING, left)
    top = Math.max(PADDING, top)

    return { left, top }
  }

  // 全局事件监听
  useEffect(() => {
    window.addEventListener('mousemove', handleMouseMove)
    window.addEventListener('mouseup', handleMouseUp)
    return () => {
      window.removeEventListener('mousemove', handleMouseMove)
      window.removeEventListener('mouseup', handleMouseUp)
    }
  }, [handleMouseMove, handleMouseUp])

  // 鼠标悬停时显示完整
  const handleMouseEnter = () => {
    setIsHovering(true)
    setEdgeMode('none')
    if (hideTimerRef.current) {
      clearTimeout(hideTimerRef.current)
      hideTimerRef.current = null
    }
  }

  const handleMouseLeave = () => {
    setIsHovering(false)
    if (!isDragging && !isOpen) {
      hideTimerRef.current = setTimeout(() => {
        setEdgeMode(checkEdge(position.x, position.y))
      }, 500)
    }
  }

  // 滚动防护：滚动期间及滚动结束后短时间内不响应边缘检测，避免滚动导致边缘闪烁
  useEffect(() => {
    let scrollTimer: ReturnType<typeof setTimeout>
    const onScroll = () => {
      scrollGuardRef.current = true
      clearTimeout(scrollTimer)
      scrollTimer = setTimeout(() => {
        scrollGuardRef.current = false
      }, 300)
    }
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => {
      window.removeEventListener('scroll', onScroll)
      clearTimeout(scrollTimer)
    }
  }, [])

  // 清理定时器
  useEffect(() => {
    return () => {
      if (hideTimerRef.current) {
        clearTimeout(hideTimerRef.current)
      }
      if (promptDismissTimerRef.current) {
        clearTimeout(promptDismissTimerRef.current)
      }
    }
  }, [])

  // 定时随机展示 quote（不检测用户活跃，低优先级：有信号或监控股票时不显示）
  useEffect(() => {
    const scheduleQuote = () => {
      const delay = 90 * 1000
      quoteTimerRef.current = setTimeout(async () => {
        // 仅在无新信号且无监控中股票时展示（低优先级）
        if (signals.length === 0 && monitoringStocks.length === 0) {
          try {
            const q = await quoteApi.getRandomQuote()
            if (q) {
              setShowingQuote(q.content)
              setTimeout(() => setShowingQuote(null), 4000)
            }
          } catch {
            // 静默失败
          }
        }
        scheduleQuote() // 循环调度
      }, delay)
    }
    scheduleQuote()

    return () => {
      if (quoteTimerRef.current) clearTimeout(quoteTimerRef.current)
    }
  }, [signals.length, monitoringStocks.length])

  // 获取提醒级别对应的颜色
  const getLevelColor = (level: string) => {
    switch (level) {
      case 'Critical': return '#ff4d4f'
      case 'Warning': return '#faad14'
      default: return '#1890ff'
    }
  }

  // 获取提醒级别对应的标签
  const getLevelTag = (level: string) => {
    switch (level) {
      case 'Critical': return '打脸警报'
      case 'Warning': return '吐槽提醒'
      default: return '理性提醒'
    }
  }

  // 清除已读信号
  const clearReadSignals = () => {
    setSignals([])
  }

  // 计算实际显示位置（边缘隐藏时偏移）
  const getDisplayPosition = () => {
    if (isOpen || isDragging || isHovering || edgeMode === 'none' || pendingPrompt) {
      return { right: 'auto', left: position.x, top: position.y, bottom: 'auto' }
    }
    // 边缘隐藏模式
    switch (edgeMode) {
      case 'left':
        return { right: 'auto', left: HIDE_OFFSET_HORIZONTAL, top: position.y, bottom: 'auto' }
      case 'right':
        return { right: HIDE_OFFSET_HORIZONTAL, left: 'auto', top: position.y, bottom: 'auto' }
      case 'top':
        return { right: 'auto', left: position.x, top: HIDE_OFFSET, bottom: 'auto' }
      case 'bottom':
        return { right: 'auto', left: position.x, top: 'auto', bottom: HIDE_OFFSET }
      default:
        return { right: 'auto', left: position.x, top: position.y, bottom: 'auto' }
    }
  }

  // 悬浮球（收起状态）
  const displayPos = getDisplayPosition()
  const floatingBall = (
    <div
      style={{
        position: 'fixed',
        ...displayPos,
        zIndex: 9999,
        cursor: 'grab',
        transition: isDragging ? 'none' : 'left 0.3s ease, right 0.3s ease',
        padding: '8px',
      }}
      onMouseDown={handleMouseDown}
      onMouseEnter={handleMouseEnter}
      onMouseLeave={handleMouseLeave}
      onDoubleClick={handleDoubleClick}
    >
      <Badge
        count={signals.length}
        size="small"
        style={{
          position: 'absolute',
          top: edgeMode === 'bottom' ? 'auto' : 0,
          right: edgeMode === 'left' ? -5 : 0,
          bottom: edgeMode === 'bottom' ? -5 : 'auto',
          zIndex: 10000,
        }}
      >
        <Tooltip title="双击打开 T 仔监控面板" placement="right">
          <TMonitorIcon
            size={56}
            animated={!isDragging}
            edgeMode={isHovering || isDragging ? 'none' : edgeMode}
            isMonitoring={monitoringStocks.length > 0}
          />
        </Tooltip>
      </Badge>
      {/* 做T提示气泡（优先级高于 Quote） */}
      {pendingPrompt && (
        <div
          style={{
            position: 'absolute',
            bottom: '100%',
            left: '50%',
            transform: 'translateX(-50%)',
            marginBottom: '8px',
            width: '280px',
            maxWidth: 'calc(100vw - 40px)',
            padding: '12px 16px',
            background: '#fffbe6',
            border: '1px solid #ffe58f',
            borderRadius: '8px',
            fontSize: '13px',
            lineHeight: '1.5',
            color: '#333',
            boxShadow: '0 2px 8px rgba(0,0,0,0.15)',
          }}
        >
          <div style={{ fontWeight: 600, textAlign: 'center', marginBottom: 6 }}>
            {pendingPrompt.stock_name}（{pendingPrompt.stock_code}）
          </div>
          <div style={{ fontSize: 12, color: '#666', textAlign: 'center', marginBottom: 8 }}>
            买入 ¥{pendingPrompt.price.toFixed(2)} × {pendingPrompt.quantity}股
          </div>
          <div style={{ textAlign: 'center', fontSize: 13, color: '#d48806', marginBottom: 12 }}>
            是做 T 吗？需要我帮你监控吗？
          </div>
          <div style={{ display: 'flex', gap: 8, justifyContent: 'center' }}>
            <Button size="small" onClick={handlePromptNo}>不是做T</Button>
            <Button size="small" type="primary" onClick={handlePromptYes}>开始监控</Button>
          </div>
          {/* 小三角 */}
          <div
            style={{
              position: 'absolute',
              top: '100%',
              left: '50%',
              transform: 'translateX(-50%)',
              width: 0,
              height: 0,
              borderLeft: '6px solid transparent',
              borderRight: '6px solid transparent',
              borderTop: '6px solid #fffbe6',
            }}
          />
        </div>
      )}
      {/* Quote 气泡（prompt 气泡显示时不重复显示） */}
      {!pendingPrompt && showingQuote && (
        <div
          style={{
            position: 'absolute',
            bottom: '100%',
            left: '50%',
            transform: 'translateX(-50%)',
            marginBottom: '8px',
            width: '150px',
            maxWidth: 'calc(100vw - 40px)',
            padding: '12px 16px',
            background: '#fffbe6',
            border: '1px solid #ffe58f',
            borderRadius: '8px',
            fontSize: '14px',
            lineHeight: '1.6',
            color: '#333',
            boxShadow: '0 2px 8px rgba(0,0,0,0.15)',
            textAlign: 'center',
            wordBreak: 'break-word',
          }}
        >
          {showingQuote}
          {/* 小三角 */}
          <div
            style={{
              position: 'absolute',
              top: '100%',
              left: '50%',
              transform: 'translateX(-50%)',
              width: 0,
              height: 0,
              borderLeft: '6px solid transparent',
              borderRight: '6px solid transparent',
              borderTop: '6px solid #fffbe6',
            }}
          />
        </div>
      )}
    </div>
  )

  // 展开面板
  const panelPos = getPanelPosition()
  const expandedPanel = (
    <div
      style={{
        position: 'fixed',
        left: panelPos.left,
        top: panelPos.top,
        zIndex: 9999,
        width: 320,
        cursor: isDragging ? 'grabbing' : 'grab',
        transition: isDragging ? 'none' : 'transform 0.2s',
      }}
      onMouseDown={handleMouseDown}
    >
      <Card
        size="small"
        title={
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <TMonitorIcon size={28} animated={false} edgeMode="none" isMonitoring={monitoringStocks.length > 0} />
              <span style={{ fontWeight: 500 }}>T 仔盯盘</span>
            </div>
            <Button
              type="text"
              size="small"
              onClick={(e) => {
                e.stopPropagation()
                setIsOpen(false)
              }}
            >
              收起
            </Button>
          </div>
        }
        extra={
          <Badge count={signals.length} size="small" />
        }
        style={{
          boxShadow: '0 4px 12px rgba(0,0,0,0.15)',
        }}
      >
        {/* 做T提示气泡（面板内） */}
        {pendingPrompt && (
          <div style={{
            marginBottom: 12,
            padding: '10px 12px',
            background: '#fffbe6',
            border: '1px solid #ffe58f',
            borderRadius: '8px',
            fontSize: '12px',
          }}>
            <div style={{ fontWeight: 600, textAlign: 'center', marginBottom: 4 }}>
              {pendingPrompt.stock_name}（{pendingPrompt.stock_code}）
            </div>
            <div style={{ fontSize: 11, color: '#666', textAlign: 'center', marginBottom: 6 }}>
              买入 ¥{pendingPrompt.price.toFixed(2)} × {pendingPrompt.quantity}股
            </div>
            <div style={{ textAlign: 'center', fontSize: 12, color: '#d48806', marginBottom: 8 }}>
              是做 T 吗？需要我帮你监控吗？
            </div>
            <div style={{ display: 'flex', gap: 8, justifyContent: 'center' }}>
              <Button size="small" onClick={handlePromptNo}>不是做T</Button>
              <Button size="small" type="primary" onClick={handlePromptYes}>开始监控</Button>
            </div>
          </div>
        )}
        {/* 监控中的股票 */}
        <div style={{ marginBottom: 16 }}>
          <div style={{
            fontSize: 12,
            color: '#666',
            marginBottom: 8,
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
          }}>
            <span>监控中 ({monitoringStocks.length})</span>
            {isRefreshing && <span style={{ fontSize: 11 }}>刷新中...</span>}
          </div>
          {monitoringStocks.length === 0 ? (
            <div style={{ textAlign: 'center', padding: '20px 0', color: '#999', fontSize: 12 }}>
              暂无监控股票
              <br />
              在持仓卡片点击"监控做T"开始
            </div>
          ) : (
            monitoringStocks.map(stock => {
              const displayPrice = prices[stock.stock_code]?.price ?? stock.current_price
              return (
              <div
                key={stock.stock_code}
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  padding: '8px 0',
                  borderBottom: '1px solid #f0f0f0',
                  fontSize: 13,
                }}
              >
                <div>
                  <div style={{ fontWeight: 500 }}>{stock.stock_name}</div>
                  <div style={{ fontSize: 11, color: '#999' }}>
                    {stock.stock_code}
                  </div>
                </div>
                <div style={{ textAlign: 'right' }}>
                  <div style={{
                    color: stock.profit_percent >= 0 ? '#52c41a' : '#ff4d4f',
                    fontWeight: 500,
                    fontSize: 14,
                  }}>
                    {stock.profit_percent >= 0 ? '+' : ''}¥{stock.profit_amount.toFixed(0)}
                  </div>
                  <div style={{
                    color: stock.profit_percent >= 0 ? '#52c41a' : '#ff4d4f',
                    fontSize: 11,
                  }}>
                    {stock.profit_percent >= 0 ? '+' : ''}{stock.profit_percent.toFixed(2)}%
                  </div>
                  <div style={{ fontSize: 10, color: '#999' }}>
                    ¥{displayPrice.toFixed(2)}
                  </div>
                </div>
                <div style={{ display: 'flex', gap: 4 }}>
                  <Button
                    size="small"
                    type="link"
                    onClick={(e) => {
                      e.stopPropagation()
                      Modal.confirm({
                        title: `确认 ${stock.stock_name} 卖出价格`,
                        content: (
                          <InputNumber
                            id={`sell-price-${stock.stock_code}`}
                            defaultValue={displayPrice}
                            step={0.01}
                            style={{ width: '100%' }}
                            min={0}
                          />
                        ),
                        onOk: async () => {
                          const input = document.getElementById(`sell-price-${stock.stock_code}`) as HTMLInputElement
                          const sellPrice = Number(input?.value || displayPrice)
                          await handleConfirmSell(stock, sellPrice)
                        },
                      })
                    }}
                  >
                    确认卖出
                  </Button>
                  <Button
                    size="small"
                    danger
                    type="link"
                    onClick={(e) => {
                      e.stopPropagation()
                      gameApi.tMonitorStop(stock.stock_code).then(async () => {
                        message.success(`已停止监控 ${stock.stock_name}`)
                        const stocks = await gameApi.tMonitorGetMonitoringStocks()
                        setMonitoringStocks(stocks)
                      }).catch((err: any) => {
                        message.error('停止监控失败: ' + err)
                      })
                    }}
                  >
                    停止
                  </Button>
                </div>
              </div>
              );
            })
          )}
        </div>

        {/* 最新信号 */}
        <div>
          <div style={{
            fontSize: 12,
            color: '#666',
            marginBottom: 8,
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
          }}>
            <span>最新信号</span>
            <Button
              type="text"
              size="small"
              icon={<ClearOutlined />}
              onClick={clearReadSignals}
              style={{ fontSize: 11, padding: 0 }}
            >
              清空
            </Button>
          </div>
          {signals.length === 0 ? (
            <div style={{ textAlign: 'center', padding: '20px 0', color: '#999', fontSize: 12 }}>
              暂无新信号
            </div>
          ) : (
            <div style={{ maxHeight: 200, overflowY: 'auto' }}>
              {signals.slice().reverse().map(signal => (
                <div
                  key={signal.id}
                  style={{
                    padding: '8px 12px',
                    marginBottom: 4,
                    background: getLevelColor(signal.level) + '10',
                    borderRadius: 4,
                    borderLeft: `3px solid ${getLevelColor(signal.level)}`,
                    fontSize: 12,
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 4 }}>
                    <Tag color={getLevelColor(signal.level)} style={{ fontSize: 10, padding: '0 4px', margin: 0 }}>
                      {getLevelTag(signal.level)}
                    </Tag>
                    <span style={{ color: '#999', fontSize: 10 }}>
                      {new Date(signal.timestamp).toLocaleTimeString()}
                    </span>
                  </div>
                  <div style={{ marginBottom: 4, fontWeight: 500 }}>
                    {signal.stock_name}
                  </div>
                  <div style={{ whiteSpace: 'pre-wrap', lineHeight: 1.5 }}>
                    {signal.message}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* T仔语录（面板内） */}
        {showingQuote && (
          <div style={{
            marginTop: 12,
            padding: '10px 12px',
            background: '#fffbe6',
            borderRadius: '8px',
            border: '1px solid #ffe58f',
            fontSize: '12px',
            textAlign: 'center',
            color: '#666',
          }}>
            {showingQuote}
          </div>
        )}
      </Card>
    </div>
  )

  // 主内容
  return (
    <>
      {isOpen ? expandedPanel : floatingBall}
    </>
  )
}

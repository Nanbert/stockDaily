import { useState, useEffect } from 'react'
import { Table, Card, Tag, Button, DatePicker, Descriptions, Spin, Tabs, Input, message } from 'antd'
import { EyeOutlined, SearchOutlined } from '@ant-design/icons'
import { useNavigate } from 'react-router-dom'
import type { Dayjs } from 'dayjs'
import { tradeSetApi } from '@/api'
import { usePriceStore, useRefresh } from '@/stores'
import { useDataChangeListener } from '@/hooks/useDataChangeListener'
import PageHeader from '@/components/PageHeader'
import type { TradeSet, BatchPnlResult } from '@/types'
import { formatPnl, formatYield } from '@/utils/pnl'

const { RangePicker } = DatePicker

export default function ClosedTradeList() {
  const [openSets, setOpenSets] = useState<TradeSet[]>([])
  const [closedSets, setClosedSets] = useState<TradeSet[]>([])
  const [pnlMap, setPnlMap] = useState<Map<number, BatchPnlResult>>(new Map())
  const [loading, setLoading] = useState(true)
  const [searchText, setSearchText] = useState('')
  const [dateRange, setDateRange] = useState<[Dayjs, Dayjs] | null>(null)
  const navigate = useNavigate()
  const prices = usePriceStore(s => s.prices)

  const loadData = async () => {
    setLoading(true)
    try {
      const [open, closed] = await Promise.all([
        tradeSetApi.getAllTradeSets('OPEN'),
        tradeSetApi.getAllTradeSets('CLOSED'),
      ])
      setOpenSets(open || [])
      setClosedSets(closed || [])

      // 批量计算进行中交易的盈亏（使用后端统一公式，避免前后端不一致）
      const openIds = (open || []).filter(s => s.current_quantity > 0).map(s => s.id)
      if (openIds.length > 0) {
        const pnlResults = await tradeSetApi.batchCalculatePnl(openIds)
        const newPnlMap = new Map<number, BatchPnlResult>()
        pnlResults.forEach(p => newPnlMap.set(p.trade_set_id, p))
        setPnlMap(newPnlMap)
      }
    } catch (e) {
      console.error('加载完整交易失败:', e)
      message.error('加载数据失败')
    } finally {
      setLoading(false)
    }
  }

  const { refreshKey } = useRefresh()
  useDataChangeListener()

  useEffect(() => {
    loadData()
  }, [refreshKey])

  // Recalculate PnL when prices update (backend cache may not be written to DB yet)
  const recalculatePnl = async () => {
    if (openSets.length === 0) return
    const openIds = openSets
      .filter(s => s.current_quantity > 0)
      .map(s => s.id)
    if (openIds.length === 0) return
    try {
      const pnlResults = await tradeSetApi.batchCalculatePnl(openIds)
      const newPnlMap = new Map<number, BatchPnlResult>()
      pnlResults.forEach(p => newPnlMap.set(p.trade_set_id, p))
      setPnlMap(newPnlMap)
    } catch (e) {
      console.error('计算盈亏失败:', e)
    }
  }

  useEffect(() => {
    recalculatePnl()
  }, [prices])

  const openColumns = [
    {
      title: '股票',
      key: 'stock',
      width: 150,
      render: (_: any, record: TradeSet) => (
        <div>
          <div style={{ fontWeight: 500 }}>{record.stock_name}</div>
          <div style={{ fontSize: 12, color: '#999' }}>{record.stock_code}</div>
        </div>
      ),
    },
    {
      title: '建仓日期',
      dataIndex: 'start_date',
      key: 'start_date',
      width: 120,
    },
    {
      title: '当前持仓',
      dataIndex: 'current_quantity',
      key: 'current_quantity',
      width: 120,
      align: 'center' as const,
      render: (qty: number) => <Tag color="blue">{qty}</Tag>,
    },
    {
      title: '平均成本',
      dataIndex: 'avg_cost',
      key: 'avg_cost',
      width: 120,
      align: 'center' as const,
      render: (cost: number) => cost.toFixed(2),
    },
    {
      title: '现价',
      dataIndex: 'current_price',
      key: 'current_price',
      width: 120,
      align: 'center' as const,
      render: (_: any, record: TradeSet) => {
        const cachedPrice = prices[record.stock_code]?.price
        const displayPrice = cachedPrice
        if (displayPrice === null || displayPrice === undefined) {
          return <span style={{ color: '#999' }}>--</span>
        }
        return <span style={{ fontSize: 16, fontWeight: 'bold' }}>{displayPrice.toFixed(2)}</span>
      },
    },
    {
      title: '总盈亏',
      key: 'total_pnl',
      width: 140,
      align: 'center' as const,
      render: (_: any, record: TradeSet) => {
        const pnl = pnlMap.get(record.id)
        if (!pnl) {
          return <span style={{ color: '#999' }}>--</span>
        }
        const pnlText = formatPnl(pnl.total_pnl)
        const yieldText = formatYield(pnl.yield_rate)
        return (
          <div style={{ textAlign: 'center' }}>
            <div style={{
              fontSize: 16,
              fontWeight: 'bold',
              color: pnlText.color,
              marginBottom: 4,
            }}>
              {pnlText.text}
            </div>
            <div style={{ fontSize: 12, color: yieldText.color }}>
              {yieldText.text}
            </div>
          </div>
        )
      },
    },
    {
      title: '做T盈亏',
      dataIndex: 'total_t_pnl',
      key: 'total_t_pnl',
      width: 120,
      align: 'center' as const,
      render: (pnl: number) => (
        <span style={{ color: pnl >= 0 ? '#52c41a' : '#ff4d4f' }}>
          {pnl >= 0 ? '+' : ''}{pnl.toFixed(2)}
        </span>
      ),
    },
    {
      title: '操作',
      key: 'action',
      width: 100,
      render: (_: any, record: TradeSet) => (
        <Button
          type="text"
          icon={<EyeOutlined />}
          size="small"
          onClick={() => navigate(`/closed-trades/${record.id}`)}
        >
          详情
        </Button>
      ),
    },
  ]

  const closedColumns = [
    {
      title: '股票',
      key: 'stock',
      width: 150,
      render: (_: any, record: TradeSet) => (
        <div>
          <div style={{ fontWeight: 500 }}>{record.stock_name}</div>
          <div style={{ fontSize: 12, color: '#999' }}>{record.stock_code}</div>
        </div>
      ),
    },
    {
      title: '建仓日期',
      dataIndex: 'start_date',
      key: 'start_date',
      width: 120,
    },
    {
      title: '平仓日期',
      dataIndex: 'end_date',
      key: 'end_date',
      width: 120,
    },
    {
      title: '持有天数',
      dataIndex: 'hold_days',
      key: 'hold_days',
      width: 100,
      align: 'center' as const,
      render: (days: number) => <Tag color="geekblue">{days} 天</Tag>,
    },
    {
      title: '总盈亏',
      dataIndex: 'net_profit',
      key: 'net_profit',
      width: 140,
      align: 'center' as const,
      render: (pnl: number, record: TradeSet) => {
        const totalInvestment = record.avg_cost * (record.total_buy_quantity - record.total_sell_quantity) || record.total_buy_amount
        const pnlPercent = totalInvestment > 0
          ? (pnl / totalInvestment * 100)
          : 0
        return (
          <div style={{ textAlign: 'center' }}>
            <div style={{
              fontSize: 16,
              fontWeight: 'bold',
              color: pnl >= 0 ? '#52c41a' : '#ff4d4f',
              marginBottom: 4,
            }}>
              {pnl >= 0 ? '+' : ''}{pnl.toFixed(2)}
            </div>
            <div style={{ fontSize: 12, color: pnl >= 0 ? '#52c41a' : '#ff4d4f' }}>
              {pnlPercent >= 0 ? '+' : ''}{pnlPercent.toFixed(2)}%
            </div>
          </div>
        )
      },
    },
    {
      title: '做T盈亏',
      dataIndex: 'total_t_pnl',
      key: 'total_t_pnl',
      width: 120,
      align: 'center' as const,
      render: (pnl: number) => (
        <span style={{ color: pnl >= 0 ? '#52c41a' : '#ff4d4f' }}>
          {pnl >= 0 ? '+' : ''}{pnl.toFixed(2)}
        </span>
      ),
    },
    {
      title: '操作',
      key: 'action',
      width: 100,
      render: (_: any, record: TradeSet) => (
        <Button
          type="text"
          icon={<EyeOutlined />}
          size="small"
          onClick={() => navigate(`/closed-trades/${record.id}`)}
        >
          详情
        </Button>
      ),
    },
  ]

  // 搜索过滤
  const filterBySearch = (data: TradeSet[]) => {
    if (!searchText) return data
    return data.filter(set =>
      set.stock_name.includes(searchText) ||
      set.stock_code.includes(searchText)
    )
  }

  // 日期过滤
  const filterByDate = (data: TradeSet[]) => {
    if (!dateRange || dateRange.length < 2) return data
    const start = dateRange[0].format('YYYY-MM-DD')
    const end = dateRange[1].format('YYYY-MM-DD')
    return data.filter(set => set.start_date >= start && set.start_date <= end)
  }

  const filteredOpenSets = filterByDate(filterBySearch(openSets))
  const filteredClosedSets = filterByDate(filterBySearch(closedSets))

  if (loading) {
    return (
      <div style={{ textAlign: 'center', padding: 100 }}>
        <Spin size="large" />
      </div>
    )
  }

  return (
    <div>
      <PageHeader
        title="完整交易"
        extra={
          <Button icon={<SearchOutlined />} onClick={loadData}>
            刷新
          </Button>
        }
      />

      <Card>
        <Tabs
          defaultActiveKey="open"
          items={[
            {
              key: 'open',
              label: `进行中 (${openSets.length})`,
              children: (
                <>
                  <Descriptions column={3} style={{ marginBottom: 16 }}>
                    <Descriptions.Item label="总持仓">{openSets.length} 只</Descriptions.Item>
                    <Descriptions.Item label="总市值">
                      {openSets.reduce((sum, set) => {
                        const p = prices[set.stock_code]?.price
                        return sum + p * set.current_quantity
                      }, 0).toFixed(2)} 元
                    </Descriptions.Item>
                    <Descriptions.Item label="持仓成本">
                      {openSets.reduce((sum, set) => sum + set.avg_cost * set.current_quantity, 0).toFixed(2)} 元
                    </Descriptions.Item>
                  </Descriptions>

                  <div style={{ marginBottom: 16, display: 'flex', gap: 16 }}>
                    <Input
                      placeholder="搜索股票代码/名称"
                      prefix={<SearchOutlined />}
                      allowClear
                      value={searchText}
                      onChange={(e) => setSearchText(e.target.value)}
                      style={{ width: 250 }}
                    />
                    <RangePicker
                      placeholder={['开始日期', '结束日期']}
                      value={dateRange}
                      onChange={(dates) => setDateRange(dates as [Dayjs, Dayjs] | null)}
                    />
                  </div>

                  <Table
                    columns={openColumns}
                    dataSource={filteredOpenSets}
                    rowKey="id"
                    pagination={{ pageSize: 20, showSizeChanger: true }}
                  />
                </>
              ),
            },
            {
              key: 'closed',
              label: `已平仓 (${closedSets.length})`,
              children: (
                <>
                  <Descriptions column={3} style={{ marginBottom: 16 }}>
                    <Descriptions.Item label="已平仓">{closedSets.length} 只</Descriptions.Item>
                    <Descriptions.Item label="总盈亏">
                      <span style={{
                        color: closedSets.reduce((sum, set) => sum + set.net_profit, 0) >= 0 ? '#52c41a' : '#ff4d4f',
                        fontWeight: 'bold',
                      }}>
                        {closedSets.reduce((sum, set) => sum + set.net_profit, 0).toFixed(2)} 元
                      </span>
                    </Descriptions.Item>
                  </Descriptions>

                  <div style={{ marginBottom: 16, display: 'flex', gap: 16 }}>
                    <Input
                      placeholder="搜索股票代码/名称"
                      prefix={<SearchOutlined />}
                      allowClear
                      value={searchText}
                      onChange={(e) => setSearchText(e.target.value)}
                      style={{ width: 250 }}
                    />
                    <RangePicker
                      placeholder={['开始日期', '结束日期']}
                      value={dateRange}
                      onChange={(dates) => setDateRange(dates as [Dayjs, Dayjs] | null)}
                    />
                  </div>

                  <Table
                    columns={closedColumns}
                    dataSource={filteredClosedSets}
                    rowKey="id"
                    pagination={{ pageSize: 20, showSizeChanger: true }}
                  />
                </>
              ),
            },
          ]}
        />
      </Card>
    </div>
  )
}

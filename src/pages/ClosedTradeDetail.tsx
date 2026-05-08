import { useState, useEffect } from 'react'
import { Card, Descriptions, Typography, Space, Button, Tag, Spin, Table, Alert, message, Row, Col } from 'antd'
import { ArrowLeftOutlined, ReloadOutlined } from '@ant-design/icons'
import { useParams, useNavigate } from 'react-router-dom'
import dayjs from 'dayjs'
import { tradeSetApi, tTradeApi } from '@/api'
import type { TradeSet, TradeSetOperation, TradeCategory, TPairWithDetail, TradeSetPnl, IndicatorStatistics, TradeSetIndicatorSignal } from '@/types'

const { Title } = Typography

export default function ClosedTradeDetail() {
  const { id } = useParams<{ id: string }>()
  const navigate = useNavigate()
  const [tradeSet, setTradeSet] = useState<TradeSet | null>(null)
  const [operations, setOperations] = useState<TradeSetOperation[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  // 技术指标相关状态
  const [indicatorStats, setIndicatorStats] = useState<IndicatorStatistics[]>([])
  const [indicatorSignals, setIndicatorSignals] = useState<TradeSetIndicatorSignal[]>([])
  const [calculatingIndicators, setCalculatingIndicators] = useState(false)

  const [tPairs, setTPairs] = useState<TPairWithDetail[]>([])
  const [pnl, setPnl] = useState<TradeSetPnl | null>(null)

  useEffect(() => {
    loadDetail()
  }, [id])

  const loadDetail = async () => {
    if (!id) {
      setError('缺少交易ID参数')
      return
    }
    const parsedId = parseInt(id)
    if (isNaN(parsedId)) {
      setError(`无效的交易ID: ${id}`)
      return
    }
    setLoading(true)
    setError(null)
    try {
      const [setResult, pairs, pnlResult, statsResult, signalsResult] = await Promise.all([
        tradeSetApi.getTradeSetById(parsedId),
        tTradeApi.getTTradePairsBySet(parsedId),
        tradeSetApi.calculatePnl(parsedId),
        tradeSetApi.getIndicators(parsedId),
        tradeSetApi.getIndicatorSignals(parsedId),
      ])

      setTradeSet(setResult[0])
      setOperations(setResult[1])
      setTPairs(pairs)
      setPnl(pnlResult)
      setIndicatorStats(statsResult)
      setIndicatorSignals(signalsResult)
    } catch (e: any) {
      console.error('加载交易详情失败:', e)
      const errorMsg = e?.toString() || '加载失败'
      setError(errorMsg)
      message.error('加载交易详情失败: ' + errorMsg)
    } finally {
      setLoading(false)
    }
  }

  // 计算技术指标
  const handleCalculateIndicators = async () => {
    if (!id) return
    const parsedId = parseInt(id)
    if (isNaN(parsedId)) return

    setCalculatingIndicators(true)
    try {
      const stats = await tradeSetApi.calculateIndicators(parsedId)
      const signals = await tradeSetApi.getIndicatorSignals(parsedId)
      setIndicatorStats(stats)
      setIndicatorSignals(signals)
      message.success('指标计算完成')
    } catch (e: any) {
      console.error('计算指标失败:', e)
      message.error('计算指标失败: ' + (e?.toString() || '未知错误'))
    } finally {
      setCalculatingIndicators(false)
    }
  }

  const getHoldOperations = () => {
    return operations
      .filter(op => op.trade_category === 'INIT' || op.trade_category === 'ADD')
      .sort((a, b) => a.trade_date.localeCompare(b.trade_date))
  }

  const tPairColumns = [
    {
      title: '买入日期',
      dataIndex: 'buy_date',
      key: 'buy_date',
      width: 120,
    },
    {
      title: '卖出日期',
      dataIndex: 'sell_date',
      key: 'sell_date',
      width: 120,
    },
    {
      title: '持仓天数',
      key: 'hold_days',
      width: 100,
      render: (_: any, record: any) => {
        const buyDate = dayjs(record.buy_date)
        const sellDate = dayjs(record.sell_date)
        return `${sellDate.diff(buyDate, 'day')}天`
      },
    },
    {
      title: '买入价格',
      dataIndex: 'buy_price',
      key: 'buy_price',
      width: 120,
      render: (price: number) => price.toFixed(2),
    },
    {
      title: '卖出价格',
      dataIndex: 'sell_price',
      key: 'sell_price',
      width: 120,
      render: (price: number) => price.toFixed(2),
    },
    {
      title: '数量',
      dataIndex: 't_quantity',
      key: 't_quantity',
      width: 100,
    },
    {
      title: '手续费合计',
      key: 'total_fee',
      width: 120,
      render: (_: any, record: any) => {
        return ((record.buy_commission || 0) + (record.buy_transfer_fee || 0) +
          (record.sell_commission || 0) + (record.sell_stamp_tax || 0) +
          (record.sell_transfer_fee || 0)).toFixed(2)
      },
    },
    {
      title: '做T净收益',
      key: 'net_t_pnl',
      width: 140,
      render: (_: any, record: any) => {
        const netPnl = record.t_pnl || 0
        return (
          <span style={{ color: netPnl >= 0 ? '#52c41a' : '#ff4d4f', fontWeight: 'bold' }}>
            {netPnl >= 0 ? '+' : ''}{netPnl.toFixed(2)}
          </span>
        )
      },
    },
  ]

  const holdOpColumns = [
    {
      title: '日期',
      dataIndex: 'trade_date',
      key: 'trade_date',
      width: 120,
    },
    {
      title: '类型',
      dataIndex: 'trade_category',
      key: 'category',
      width: 100,
      render: (category: TradeCategory) => (
        <Tag color={category === 'INIT' ? 'green' : 'gold'}>
          {category === 'INIT' ? '建仓' : '加仓'}
        </Tag>
      ),
    },
    {
      title: '数量',
      dataIndex: 'quantity',
      key: 'quantity',
      width: 100,
    },
    {
      title: '价格',
      dataIndex: 'price',
      key: 'price',
      width: 120,
      render: (price: number) => price.toFixed(2),
    },
    {
      title: '金额',
      dataIndex: 'amount',
      key: 'amount',
      width: 120,
      render: (amount: number) => amount.toFixed(2),
    },
    {
      title: '佣金',
      dataIndex: 'commission',
      key: 'commission',
      width: 100,
      render: (v: number) => v.toFixed(2),
    },
    {
      title: '过户费',
      dataIndex: 'transfer_fee',
      key: 'transfer_fee',
      width: 100,
      render: (v: number) => v.toFixed(3),
    },
    {
      title: '手续费合计',
      key: 'total_fee',
      width: 120,
      render: (_: any, record: any) => {
        return (record.commission + record.transfer_fee).toFixed(2)
      },
    },
  ]

  const signalColumns = [
    {
      title: '日期',
      dataIndex: 'signal_date',
      key: 'signal_date',
      width: 120,
    },
    {
      title: '指标',
      dataIndex: 'algorithm_id',
      key: 'algorithm_id',
      width: 80,
      render: (id: string) => (
        <Tag color="blue">{id.toUpperCase()}</Tag>
      ),
    },
    {
      title: '类型',
      dataIndex: 'signal_type',
      key: 'signal_type',
      width: 100,
      render: (type: string) => (
        <Tag color={type === 'POSITIVE' ? 'green' : type === 'NEGATIVE' ? 'red' : 'default'}>
          {type === 'POSITIVE' ? '利好' : type === 'NEGATIVE' ? '利空' : '中性'}
        </Tag>
      ),
    },
    {
      title: '信号',
      dataIndex: 'signal_name',
      key: 'signal_name',
      width: 100,
    },
    {
      title: '描述',
      dataIndex: 'description',
      key: 'description',
      ellipsis: true,
    },
  ]

  if (loading) {
    return <Spin size="large" style={{ display: 'block', margin: '100px auto' }} />
  }

  if (error) {
    return (
      <Space direction="vertical" style={{ width: '100%', padding: 24 }}>
        <Button icon={<ArrowLeftOutlined />} onClick={() => navigate('/closed-trades')}>
          返回列表
        </Button>
        <Alert
          message="加载失败"
          description={error}
          type="error"
          showIcon
          action={
            <Button size="small" onClick={loadDetail}>
              重试
            </Button>
          }
        />
      </Space>
    )
  }

  if (!tradeSet) {
    return (
      <Space direction="vertical" style={{ width: '100%', padding: 24 }}>
        <Button icon={<ArrowLeftOutlined />} onClick={() => navigate('/closed-trades')}>
          返回列表
        </Button>
        <Alert message="交易不存在" type="warning" showIcon />
      </Space>
    )
  }

  const isClosed = tradeSet.status === 'CLOSED'
  const holdOps = getHoldOperations()

  const getClosePrice = (): number | null => {
    if (!isClosed) return null
    const sells = operations
      .filter(op => op.trade_type === 'SELL')
      .sort((a, b) => b.trade_date.localeCompare(a.trade_date))
    return sells.length > 0 ? sells[0].price : null
  }

  const closePrice = getClosePrice()

  const calculateHoldDays = (): number => {
    if (isClosed) {
      return tradeSet.hold_days
    }
    const start = dayjs(tradeSet.start_date)
    const now = dayjs()
    return now.diff(start, 'day')
  }

  const displayHoldDays = calculateHoldDays()

  const totalProfit = isClosed ? tradeSet.net_profit : pnl?.total_pnl ?? null
  const holdProfit = pnl?.floating_pnl ?? 0

  const priceLabel = isClosed ? '平仓价格' : '现价'
  const displayPrice = isClosed ? closePrice : tradeSet.current_price

  return (
    <div>
      <Space style={{ marginBottom: 24 }}>
        <Button icon={<ArrowLeftOutlined />} onClick={() => navigate('/closed-trades')}>
          返回列表
        </Button>
        <Title level={3} style={{ margin: 0 }}>
          {tradeSet.stock_name} ({tradeSet.stock_code})
        </Title>
        <Tag color={isClosed ? 'default' : 'processing'}>
          {isClosed ? '已完成' : '进行中'}
        </Tag>
      </Space>

      {/* 核心指标 */}
      <Card title="核心指标" style={{ marginBottom: 24 }}>
        <Descriptions bordered column={4}>
          <Descriptions.Item label="建仓日期">{tradeSet.start_date}</Descriptions.Item>
          <Descriptions.Item label="平仓日期">{tradeSet.end_date || '-'}</Descriptions.Item>
          <Descriptions.Item label="持仓数量">
            <Tag color="blue">{tradeSet.current_quantity}</Tag>
          </Descriptions.Item>
          <Descriptions.Item label="平均成本" contentStyle={{ fontWeight: 'bold' }}>
            {tradeSet.avg_cost.toFixed(2)}
          </Descriptions.Item>
          <Descriptions.Item label={priceLabel} contentStyle={{ fontSize: 16, fontWeight: 'bold' }}>
            {displayPrice ? displayPrice.toFixed(2) : '-'}
          </Descriptions.Item>
          <Descriptions.Item label="持仓天数">
            {displayHoldDays}天
          </Descriptions.Item>
          <Descriptions.Item label="加仓次数">{holdOps.length - 1}次</Descriptions.Item>
          <Descriptions.Item label="做T次数">{tradeSet.t_count}次</Descriptions.Item>
          <Descriptions.Item label="总手续费">
            <strong>{(tradeSet.total_commission + tradeSet.total_stamp_tax + tradeSet.total_transfer_fee).toFixed(2)}</strong>
          </Descriptions.Item>
          <Descriptions.Item label="总佣金">
            {tradeSet.total_commission.toFixed(2)}
          </Descriptions.Item>
          <Descriptions.Item label="总印花税">
            {tradeSet.total_stamp_tax.toFixed(2)}
          </Descriptions.Item>
          <Descriptions.Item label="总过户费">
            {tradeSet.total_transfer_fee.toFixed(2)}
          </Descriptions.Item>
          <Descriptions.Item label="做T成功率">
            {tradeSet.t_count > 0
              ? `${((tradeSet.t_success_count / tradeSet.t_count) * 100).toFixed(1)}%`
              : '-'}
          </Descriptions.Item>
          <Descriptions.Item label="做T总利润" contentStyle={{
            color: tradeSet.total_t_pnl >= 0 ? '#52c41a' : '#ff4d4f',
            fontWeight: 'bold',
            fontSize: 16
          }}>
            {tradeSet.total_t_pnl >= 0 ? '+' : ''}{tradeSet.total_t_pnl.toFixed(2)}
          </Descriptions.Item>
          <Descriptions.Item label={isClosed ? '平仓盈亏' : '持仓盈亏'} contentStyle={{
            color: holdProfit && holdProfit >= 0 ? '#52c41a' : '#ff4d4f',
            fontWeight: 'bold',
            fontSize: 16
          }}>
            {holdProfit !== null ? `${holdProfit >= 0 ? '+' : ''}${holdProfit.toFixed(2)}` : '-'}
          </Descriptions.Item>
          <Descriptions.Item label="总盈亏" contentStyle={{
            color: totalProfit && totalProfit >= 0 ? '#52c41a' : '#ff4d4f',
            fontWeight: 'bold',
            fontSize: 20
          }}>
            {totalProfit !== null ? `${totalProfit >= 0 ? '+' : ''}${totalProfit.toFixed(2)}` : '-'}
          </Descriptions.Item>
        </Descriptions>
      </Card>

      {/* 做T明细 */}
      <Card title="做T明细" style={{ marginBottom: 24 }}>
        <Table
          columns={tPairColumns}
          dataSource={tPairs}
          rowKey="id"
          pagination={false}
        />
      </Card>

      {/* 底仓明细 */}
      <Card title="底仓明细" style={{ marginBottom: 24 }}>
        <Table
          columns={holdOpColumns}
          dataSource={holdOps}
          rowKey="id"
          pagination={false}
        />
      </Card>

      {/* 技术指标信号 */}
      <Card
        title="技术指标"
        extra={
          <Button
            type="primary"
            size="small"
            icon={<ReloadOutlined spin={calculatingIndicators} />}
            onClick={handleCalculateIndicators}
            disabled={calculatingIndicators}
          >
            {calculatingIndicators ? '计算中...' : '重新计算'}
          </Button>
        }
      >
        {indicatorStats.length > 0 ? (
          <div style={{ marginBottom: 24 }}>
            <Row gutter={16}>
              {indicatorStats.map(stat => (
                <Col span={8} key={stat.algorithm_id}>
                  <Card
                    title={stat.algorithm_name}
                    size="small"
                    style={{ height: '100%' }}
                  >
                    <Space wrap direction="vertical" style={{ width: '100%' }}>
                      {stat.signals.map(s => (
                        <Tag
                          key={s.tag}
                          color={s.signal_type === 'POSITIVE' ? 'green' : s.signal_type === 'NEGATIVE' ? 'red' : 'default'}
                          style={{ fontSize: 14, padding: '4px 12px' }}
                        >
                          {s.name}: {s.count} 次
                        </Tag>
                      ))}
                      {stat.signals.length === 0 && (
                        <span style={{ color: '#999' }}>暂无信号</span>
                      )}
                    </Space>
                  </Card>
                </Col>
              ))}
            </Row>
          </div>
        ) : (
          <Alert
            message="暂无技术指标数据"
            description="点击右上角按钮计算该交易持仓期间的 MACD/RSI/KDJ 技术指标信号"
            type="info"
            showIcon
            style={{ marginBottom: 24 }}
          />
        )}

        {indicatorSignals.length > 0 && (
          <Table
            title={() => '信号历史'}
            columns={signalColumns}
            dataSource={indicatorSignals.sort((a, b) => b.signal_date.localeCompare(a.signal_date))}
            rowKey="id"
            pagination={{ pageSize: 20 }}
          />
        )}
      </Card>
    </div>
  )
}

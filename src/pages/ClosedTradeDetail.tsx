import { useState, useEffect } from 'react'
import { Card, Descriptions, Typography, Space, Button, Tag, Spin, Table, Alert, message, Modal, Form, Select, DatePicker, Input } from 'antd'
import { ArrowLeftOutlined } from '@ant-design/icons'
import { useParams, useNavigate } from 'react-router-dom'
import dayjs from 'dayjs'
import { tradeSetApi, tTradeApi, corporateActionApi } from '@/api'
import { usePriceStore, useRefresh } from '@/stores'
import { useDataChangeListener } from '@/hooks/useDataChangeListener'
import type { TradeSet, TradeSetOperation, TradeCategory, TPairWithDetail, TradeSetPnl, CorporateAction } from '@/types'

const { Title } = Typography

export default function ClosedTradeDetail() {
  const { id } = useParams<{ id: string }>()
  const navigate = useNavigate()
  const [tradeSet, setTradeSet] = useState<TradeSet | null>(null)
  const [operations, setOperations] = useState<TradeSetOperation[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const prices = usePriceStore(s => s.prices)

  const [tPairs, setTPairs] = useState<TPairWithDetail[]>([])
  const [pnl, setPnl] = useState<TradeSetPnl | null>(null)
  const [corporateActions, setCorporateActions] = useState<CorporateAction[]>([])
  const [showCorporateActionModal, setShowCorporateActionModal] = useState(false)
  const [form] = Form.useForm()

  const { refreshKey } = useRefresh()
  useDataChangeListener()

  useEffect(() => {
    loadDetail()
  }, [id, refreshKey])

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
      const [setResult, pairs, pnlResult, caResult] = await Promise.all([
        tradeSetApi.getTradeSetById(parsedId),
        tTradeApi.getTTradePairsBySet(parsedId),
        tradeSetApi.calculatePnl(parsedId),
        corporateActionApi.getActions(parsedId),
      ])

      setTradeSet(setResult[0])
      setOperations(setResult[1])
      setTPairs(pairs)
      setPnl(pnlResult)
      setCorporateActions(caResult)
    } catch (e: any) {
      console.error('加载交易详情失败:', e)
      const errorMsg = e?.toString() || '加载失败'
      setError(errorMsg)
      message.error('加载交易详情失败: ' + errorMsg)
    } finally {
      setLoading(false)
    }
  }

  const getHoldOperations = () => {
    return operations
      .filter(op => op.trade_category === 'INIT' || op.trade_category === 'ADD' || op.trade_category === 'CLOSE')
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
      render: (category: TradeCategory) => {
        const config: Record<string, { color: string; label: string }> = {
          INIT: { color: 'green', label: '建仓' },
          ADD: { color: 'gold', label: '加仓' },
          CLOSE: { color: 'red', label: '平仓' },
        }
        const c = config[category] || { color: 'default', label: category }
        return <Tag color={c.color}>{c.label}</Tag>
      },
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

  // 清仓后 avg_cost 为 0，从操作记录计算历史平均成本
  const displayAvgCost = tradeSet.avg_cost > 0 ? tradeSet.avg_cost : (() => {
    const buys = operations.filter(op => op.trade_type === 'BUY')
    const totalAmount = buys.reduce((sum, op) => sum + op.amount, 0)
    const totalQty = buys.reduce((sum, op) => sum + op.quantity, 0)
    return totalQty > 0 ? totalAmount / totalQty : 0
  })()

  // 清仓后从最后一笔卖出获取平仓数量
  const closeQuantity = isClosed ? (() => {
    const sells = operations
      .filter(op => op.trade_type === 'SELL')
      .sort((a, b) => b.trade_date.localeCompare(a.trade_date))
    return sells.length > 0 ? sells[0].quantity : 0
  })() : tradeSet.current_quantity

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
  // 已平仓：平仓盈亏 = net_profit（已含所有费用和做T收益）
  // 未平仓：持仓盈亏 = floating_pnl（ unrealized ）
  const holdProfit = isClosed ? tradeSet.net_profit : (pnl?.floating_pnl ?? 0)

  const priceLabel = isClosed ? '平仓价格' : '现价'
  const realtimePrice = prices[tradeSet.stock_code]?.price
  const displayPrice = isClosed ? closePrice : (realtimePrice ?? null)

  const handleAddCorporateAction = async (values: any) => {
    if (!tradeSet) return
    try {
      await corporateActionApi.addAction({
        trade_set_id: tradeSet.id,
        action_date: values.actionDate.format('YYYY-MM-DD'),
        action_type: values.actionType,
        ratio_text: values.ratioText,
        note: values.note,
      })
      message.success('公司行为已录入，持仓成本已自动调整')
      setShowCorporateActionModal(false)
      loadDetail()
    } catch (e: any) {
      message.error(`录入失败: ${e?.toString() || '未知错误'}`)
    }
  }

  const handleDeleteCorporateAction = async (id: number) => {
    Modal.confirm({
      title: '确认删除',
      content: '删除后将自动反向回退持仓成本，确认删除？',
      okText: '确认删除',
      okType: 'danger',
      cancelText: '取消',
      onOk: async () => {
        try {
          await corporateActionApi.deleteAction(id)
          message.success('已删除并回退成本')
          loadDetail()
        } catch (e: any) {
          message.error(`删除失败: ${e?.toString() || '未知错误'}`)
        }
      },
    })
  }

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
          <Descriptions.Item label={isClosed ? '平仓数量' : '持仓数量'}>
            <Tag color="blue">{isClosed ? closeQuantity : tradeSet.current_quantity}</Tag>
          </Descriptions.Item>
          <Descriptions.Item label="平均成本" contentStyle={{ fontWeight: 'bold' }}>
            {displayAvgCost.toFixed(2)}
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

      {/* 公司行为记录 */}
      <Card
        title="公司行为（分红送股）"
        extra={
          !isClosed && (
            <Button type="primary" size="small" onClick={() => setShowCorporateActionModal(true)}>
              添加公司行为
            </Button>
          )
        }
        style={{ marginBottom: 24 }}
      >
        {corporateActions.length === 0 ? (
          <Typography.Text type="secondary">暂无公司行为记录</Typography.Text>
        ) : (
          <Table
            columns={[
              {
                title: '日期',
                dataIndex: 'action_date',
                key: 'action_date',
                width: 120,
              },
              {
                title: '类型',
                dataIndex: 'action_type',
                key: 'action_type',
                width: 100,
                render: (type: string) => {
                  const config: Record<string, { color: string; label: string }> = {
                    BONUS: { color: 'orange', label: '送股' },
                    CONVERSION: { color: 'cyan', label: '转增' },
                    DIVIDEND: { color: 'red', label: '派息' },
                  }
                  const c = config[type] || { color: 'default', label: type }
                  return <Tag color={c.color}>{c.label}</Tag>
                },
              },
              {
                title: '比例',
                dataIndex: 'ratio_text',
                key: 'ratio_text',
                width: 120,
              },
              {
                title: '调整后每股变化',
                key: 'ratio_number',
                width: 140,
                render: (_: any, record: CorporateAction) => {
                  if (record.action_type === 'DIVIDEND') {
                    return `每股派息 ${(record.ratio_number).toFixed(4)} 元`
                  }
                  return `每股送 ${(record.ratio_number).toFixed(4)} 股`
                },
              },
              {
                title: '备注',
                dataIndex: 'note',
                key: 'note',
                ellipsis: true,
              },
              {
                title: '操作',
                key: 'action',
                width: 80,
                render: (_: any, record: CorporateAction) => (
                  <Button
                    type="link"
                    danger
                    size="small"
                    onClick={() => handleDeleteCorporateAction(record.id)}
                  >
                    删除
                  </Button>
                ),
              },
            ]}
            dataSource={corporateActions}
            rowKey="id"
            pagination={false}
            size="small"
          />
        )}
      </Card>

      {/* 公司行为录入弹窗 */}
      <Modal
        title="添加公司行为（分红送股）"
        open={showCorporateActionModal}
        onCancel={() => setShowCorporateActionModal(false)}
        onOk={() => {
          form.submit()
        }}
        okText="录入并自动调整成本"
        width={500}
      >
        <Form
          form={form}
          layout="vertical"
          onFinish={handleAddCorporateAction}
        >
          <Form.Item
            name="actionType"
            label="行为类型"
            rules={[{ required: true, message: '请选择类型' }]}
          >
            <Select>
              <Select.Option value="BONUS">送股</Select.Option>
              <Select.Option value="CONVERSION">转增</Select.Option>
              <Select.Option value="DIVIDEND">派息（现金分红）</Select.Option>
            </Select>
          </Form.Item>
          <Form.Item
            name="actionDate"
            label="除权除息日"
            rules={[{ required: true, message: '请选择日期' }]}
          >
            <DatePicker style={{ width: '100%' }} />
          </Form.Item>
          <Form.Item
            name="ratioText"
            label="比例描述"
            rules={[{ required: true, message: '请输入比例' }]}
            help='格式如: 10送5、10转3、10派3元'
          >
            <Input placeholder="例如: 10送5" />
          </Form.Item>
          <Form.Item
            name="note"
            label="备注"
          >
            <Input.TextArea rows={2} placeholder="可选备注信息" />
          </Form.Item>
        </Form>
      </Modal>
    </div>
  )
}

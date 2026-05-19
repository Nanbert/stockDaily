import { useState, useEffect } from 'react'
import { Table, Button, Space, message, Popconfirm, Spin, Checkbox } from 'antd'
import { EditOutlined, DeleteOutlined } from '@ant-design/icons'
import { tradeApi } from '@/api'
import { usePriceStore, useRefresh } from '@/stores'
import { useDataChangeListener } from '@/hooks/useDataChangeListener'
import TradeForm from '@/components/TradeForm'
import PageHeader from '@/components/PageHeader'
import type { Trade, CreateTradeDto, UpdateTradeDto } from '@/types'

export default function TradeList() {
  const [trades, setTrades] = useState<Trade[]>([])
  const [loading, setLoading] = useState(true)
  const [isModalOpen, setIsModalOpen] = useState(false)
  const [editingTrade, setEditingTrade] = useState<Trade | null>(null)
  const [showClosed, setShowClosed] = useState(false)
  const prices = usePriceStore(s => s.prices)

  const loadData = async () => {
    try {
      const [tradesResult] = await tradeApi.getTrades({
        page: 1,
        pageSize: 1000,
        includeClosed: showClosed,
      })
      setTrades(tradesResult || [])
    } catch (e) {
      console.error('加载交易记录失败:', e)
      message.error('加载交易记录失败')
      setTrades([])
    } finally {
      setLoading(false)
    }
  }

  const { refreshKey } = useRefresh()
  useDataChangeListener()

  useEffect(() => {
    loadData()
  }, [refreshKey, showClosed])

  const handleSubmit = async (tradeData: CreateTradeDto | UpdateTradeDto) => {
    try {
      if (editingTrade) {
        await tradeApi.updateTrade(editingTrade.id, tradeData)
        message.success('更新成功')
      } else {
        await tradeApi.createTrade(tradeData as CreateTradeDto)
        message.success('添加成功')
      }
      setIsModalOpen(false)
      setEditingTrade(null)
      loadData()
    } catch (e: any) {
      message.error('保存失败: ' + e)
    }
  }

  const handleDelete = async (id: number) => {
    try {
      await tradeApi.deleteTrade(id)
      message.success('删除成功')
      loadData()
    } catch (e: any) {
      message.error('删除失败: ' + e)
    }
  }

  const handleEdit = (record: Trade) => {
    setEditingTrade(record)
    setIsModalOpen(true)
  }

  const columns = [
    {
      title: '股票代码',
      dataIndex: 'stock_code',
      key: 'stock_code',
    },
    {
      title: '股票名称',
      dataIndex: 'stock_name',
      key: 'stock_name',
    },
    {
      title: '类型',
      dataIndex: 'trade_type',
      key: 'trade_type',
      render: (type: string) => (
        <span style={{ color: type === 'BUY' ? 'red' : 'green' }}>
          {type === 'BUY' ? '买入' : '卖出'}
        </span>
      ),
    },
    {
      title: '日期',
      dataIndex: 'trade_date',
      key: 'trade_date',
    },
    {
      title: '数量',
      dataIndex: 'quantity',
      key: 'quantity',
    },
    {
      title: '现价',
      key: 'current_price',
      render: (_: any, record: Trade) => {
        const cached = prices[record.stock_code]?.price
        return cached ? <span style={{ color: cached >= record.price ? '#52c41a' : '#ff4d4f' }}>{cached.toFixed(2)}</span> : '-'
      },
    },
    {
      title: '价格',
      dataIndex: 'price',
      key: 'price',
      render: (price: number) => price.toFixed(2),
    },
    {
      title: '金额',
      dataIndex: 'amount',
      key: 'amount',
      render: (amount: number) => amount.toFixed(2),
    },
    {
      title: '手续费',
      key: 'fee',
      render: (_: any, record: Trade) => (record.commission + record.stamp_tax + record.transfer_fee).toFixed(2),
    },
    {
      title: '操作',
      key: 'action',
      render: (_: any, record: Trade) => (
        <Space>
          <Button type="text" icon={<EditOutlined />} size="small" onClick={() => handleEdit(record)}>
            编辑
          </Button>
          <Popconfirm
            title="确定删除这条交易记录？"
            onConfirm={() => handleDelete(record.id)}
            okText="确定"
            cancelText="取消"
          >
            <Button type="text" danger icon={<DeleteOutlined />} size="small">
              删除
            </Button>
          </Popconfirm>
        </Space>
      ),
    },
  ]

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
        title="交易记录"
        onReload={loadData}
        onAdd={() => {
          setEditingTrade(null)
          setIsModalOpen(true)
        }}
        addText="添加交易"
      />
      <Checkbox checked={showClosed} onChange={e => setShowClosed(e.target.checked)} style={{ marginBottom: 12 }}>
        显示已平仓
      </Checkbox>
      <Table
        columns={columns}
        dataSource={trades}
        rowKey="id"
        pagination={{ pageSize: 20 }}
      />
      <TradeForm
        visible={isModalOpen}
        editingTrade={editingTrade}
        onCancel={() => {
          setIsModalOpen(false)
          setEditingTrade(null)
        }}
        onSubmit={handleSubmit}
      />
    </div>
  )
}

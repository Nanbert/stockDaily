import { useEffect, useState } from 'react'
import { Table, Tag, Empty, Card, Statistic, Row, Col } from 'antd'
import { gameApi, TRegret } from '@/api'

export default function RegretHistoryTable() {
  const [list, setList] = useState<TRegret[]>([])
  const [loading, setLoading] = useState(false)

  useEffect(() => {
    setLoading(true)
    gameApi.getAllRegrets()
      .then(setList)
      .finally(() => setLoading(false))
  }, [])

  const totalRegret = list.reduce((sum, r) => sum + r.regret_amount, 0)
  const top3 = [...list].sort((a, b) => b.regret_amount - a.regret_amount).slice(0, 3)

  const columns = [
    {
      title: '股票',
      key: 'stock',
      render: (_: any, record: TRegret) => (
        <div>
          <div style={{ fontWeight: 500 }}>{record.stock_name}</div>
          <div style={{ fontSize: 11, color: '#999' }}>{record.stock_code}</div>
        </div>
      ),
    },
    {
      title: '峰值浮盈',
      dataIndex: 'peak_profit',
      render: (v: number) => <span style={{ color: '#52c41a' }}>+¥{v.toFixed(0)}</span>,
    },
    {
      title: '实际盈亏',
      dataIndex: 'final_profit',
      render: (v: number) => (
        <span style={{ color: v >= 0 ? '#52c41a' : '#ff4d4f' }}>
          {v >= 0 ? '+' : ''}¥{v.toFixed(0)}
        </span>
      ),
    },
    {
      title: '少赚',
      dataIndex: 'regret_amount',
      render: (v: number) => <Tag color="orange">¥{v.toFixed(0)}</Tag>,
    },
    {
      title: '卖出时间',
      dataIndex: 'sell_time',
      render: (v: string) => <span style={{ fontSize: 12, color: '#999' }}>{v}</span>,
    },
  ]

  if (!loading && list.length === 0) {
    return (
      <Card>
        <Empty description="暂无后悔记录，加油保持理性！" />
      </Card>
    )
  }

  return (
    <Card title="📝 后悔记忆录" loading={loading}>
      <Row gutter={16} style={{ marginBottom: 16 }}>
        <Col span={8}>
          <Statistic title="累计少赚" value={totalRegret} prefix="¥" precision={0} />
        </Col>
        <Col span={8}>
          <Statistic title="后悔次数" value={list.length} />
        </Col>
        <Col span={8}>
          <Statistic
            title="最伤一笔"
            value={top3[0]?.regret_amount || 0}
            prefix="¥"
            precision={0}
          />
        </Col>
      </Row>
      <Table
        dataSource={list}
        columns={columns}
        rowKey="id"
        pagination={{ pageSize: 10 }}
      />
    </Card>
  )
}

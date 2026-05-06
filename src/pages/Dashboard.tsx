import { Card, Row, Col, Statistic, Spin } from 'antd'
import {
  ArrowUpOutlined,
  DollarOutlined,
  RiseOutlined,
  FallOutlined,
} from '@ant-design/icons'
import { useState, useEffect } from 'react'
import { statsApi, positionApi } from '@/api'
import type { BasicStats, Position } from '@/types'

export default function Dashboard() {
  const [stats, setStats] = useState<BasicStats | null>(null)
  const [positions, setPositions] = useState<Position[]>([])
  const [loading, setLoading] = useState(true)

  const loadData = async () => {
    try {
      const [statsData, positionsData] = await Promise.all([
        statsApi.getBasicStats(),
        positionApi.getPositions(),
      ])
      setStats(statsData)
      setPositions(positionsData || [])
    } catch (e) {
      console.error('加载数据失败:', e)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    loadData()
  }, [])

  const totalInvestment = positions.reduce((sum, p) => sum + p.total_investment, 0)
  const totalTPnl = positions.reduce((sum, p) => sum + p.total_t_pnl, 0)
  const totalFloatingPnl = positions.reduce((sum, p) => {
    if (!p.current_price) return sum
    return sum + (p.current_price - p.avg_cost) * p.quantity
  }, 0)

  if (loading) {
    return (
      <div style={{ textAlign: 'center', padding: 100 }}>
        <Spin size="large" />
      </div>
    )
  }

  return (
    <div>
      <h1 style={{ marginBottom: 24 }}>仪表盘</h1>
      <Row gutter={16}>
        <Col span={6}>
          <Card>
            <Statistic
              title="总投资"
              value={totalInvestment}
              precision={2}
              valueStyle={{ color: '#1890ff' }}
              prefix={<DollarOutlined />}
              suffix="CNY"
            />
          </Card>
        </Col>
        <Col span={6}>
          <Card>
            <Statistic
              title="累计盈亏"
              value={stats?.total_pnl || 0}
              precision={2}
              valueStyle={{ color: (stats?.total_pnl || 0) >= 0 ? '#52c41a' : '#f5222d' }}
              prefix={<ArrowUpOutlined />}
              suffix="CNY"
            />
          </Card>
        </Col>
        <Col span={6}>
          <Card>
            <Statistic
              title="做T盈亏"
              value={totalTPnl}
              precision={2}
              valueStyle={{ color: totalTPnl >= 0 ? '#52c41a' : '#f5222d' }}
              prefix={<ArrowUpOutlined />}
              suffix="CNY"
            />
          </Card>
        </Col>
        <Col span={6}>
          <Card>
            <Statistic
              title="持仓数量"
              value={positions.length}
              valueStyle={{ color: '#1890ff' }}
              prefix={<DollarOutlined />}
              suffix="只"
            />
          </Card>
        </Col>
      </Row>
      <Row gutter={16} style={{ marginTop: 16 }}>
        <Col span={8}>
          <Card title="交易统计">
            <Statistic
              title="总交易次数"
              value={stats?.total_trades || 0}
              style={{ marginBottom: 16 }}
            />
            <Statistic
              title="胜率"
              value={stats?.win_rate || 0}
              precision={1}
              suffix="%"
              valueStyle={{ color: '#52c41a' }}
            />
          </Card>
        </Col>
        <Col span={8}>
          <Card title="风险指标">
            <Statistic
              title="最大盈利"
              value={stats?.max_profit || 0}
              precision={1}
              valueStyle={{ color: '#52c41a' }}
              prefix={<RiseOutlined />}
              style={{ marginBottom: 16 }}
            />
            <Statistic
              title="最大亏损"
              value={Math.abs(stats?.max_loss || 0)}
              precision={1}
              valueStyle={{ color: '#cf1322' }}
              prefix={<FallOutlined />}
            />
          </Card>
        </Col>
        <Col span={8}>
          <Card title="持仓浮动盈亏">
            <Statistic
              title="浮动盈亏"
              value={totalFloatingPnl}
              precision={2}
              valueStyle={{ color: totalFloatingPnl >= 0 ? '#52c41a' : '#f5222d' }}
              suffix="CNY"
            />
          </Card>
        </Col>
      </Row>
    </div>
  )
}

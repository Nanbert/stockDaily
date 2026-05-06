import { Card, Row, Col, Statistic, Spin } from 'antd'
import ReactECharts from 'echarts-for-react'
import { useState, useEffect } from 'react'
import { statsApi } from '@/api'
import PageHeader from '@/components/PageHeader'
import type { BasicStats, MonthlyPnl } from '@/types'

export default function Statistics() {
  const [stats, setStats] = useState<BasicStats | null>(null)
  const [monthlyData, setMonthlyData] = useState<MonthlyPnl[]>([])
  const [loading, setLoading] = useState(true)

  const loadData = async () => {
    try {
      const [statsData, monthlyPnl] = await Promise.all([
        statsApi.getBasicStats(),
        statsApi.getMonthlyPnl(),
      ])
      setStats(statsData)
      setMonthlyData(monthlyPnl || [])
    } catch (e) {
      console.error('加载统计数据失败:', e)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    loadData()
  }, [])

  const chartOption = {
    tooltip: {
      trigger: 'axis',
      formatter: (params: any) => {
        const p = params[0]
        return `${p.name}<br/>盈亏: ${p.value >= 0 ? '+' : ''}${p.value.toFixed(2)}`
      }
    },
    xAxis: {
      type: 'category',
      data: monthlyData.map(m => m.month),
    },
    yAxis: {
      type: 'value',
    },
    series: [
      {
        data: monthlyData.map(m => m.pnl),
        type: 'bar',
        itemStyle: {
          color: (params: any) => (params.value >= 0 ? '#52c41a' : '#f5222d'),
        },
      },
    ],
  }

  const distributionOption = {
    tooltip: {
      trigger: 'item',
    },
    series: [
      {
        name: '盈亏分布',
        type: 'pie',
        radius: '60%',
        data: [
          { value: stats?.win_trades || 0, name: '盈利交易' },
          { value: stats?.lose_trades || 0, name: '亏损交易' },
        ],
        itemStyle: {
          color: (params: any) => {
            if (params.name.includes('盈利')) return '#52c41a'
            return '#f5222d'
          },
        },
      },
    ],
  }

  if (loading) {
    return (
      <div style={{ textAlign: 'center', padding: 100 }}>
        <Spin size="large" />
      </div>
    )
  }

  return (
    <div>
      <PageHeader title="统计分析" onReload={loadData} />
      <Row gutter={16} style={{ marginBottom: 16 }}>
        <Col span={6}>
          <Card>
            <Statistic
              title="总交易次数"
              value={stats?.total_trades || 0}
              valueStyle={{ color: '#1890ff' }}
            />
          </Card>
        </Col>
        <Col span={6}>
          <Card>
            <Statistic
              title="盈利次数"
              value={stats?.win_trades || 0}
              valueStyle={{ color: '#52c41a' }}
            />
          </Card>
        </Col>
        <Col span={6}>
          <Card>
            <Statistic
              title="亏损次数"
              value={stats?.lose_trades || 0}
              valueStyle={{ color: '#f5222d' }}
            />
          </Card>
        </Col>
        <Col span={6}>
          <Card>
            <Statistic
              title="总胜率"
              value={stats?.win_rate || 0}
              precision={1}
              suffix="%"
              valueStyle={{ color: '#52c41a' }}
            />
          </Card>
        </Col>
      </Row>
      <Row gutter={16} style={{ marginBottom: 16 }}>
        <Col span={6}>
          <Card>
            <Statistic
              title="累计盈亏"
              value={stats?.total_pnl || 0}
              precision={2}
              valueStyle={{ color: (stats?.total_pnl || 0) >= 0 ? '#52c41a' : '#f5222d' }}
              suffix="CNY"
            />
          </Card>
        </Col>
        <Col span={6}>
          <Card>
            <Statistic
              title="平均盈亏"
              value={stats?.avg_pnl || 0}
              precision={2}
              valueStyle={{ color: (stats?.avg_pnl || 0) >= 0 ? '#52c41a' : '#f5222d' }}
              suffix="CNY"
            />
          </Card>
        </Col>
        <Col span={6}>
          <Card>
            <Statistic
              title="单笔最大盈利"
              value={stats?.max_profit || 0}
              precision={2}
              valueStyle={{ color: '#52c41a' }}
              suffix="CNY"
            />
          </Card>
        </Col>
        <Col span={6}>
          <Card>
            <Statistic
              title="单笔最大亏损"
              value={Math.abs(stats?.max_loss || 0)}
              precision={2}
              valueStyle={{ color: '#f5222d' }}
              suffix="CNY"
            />
          </Card>
        </Col>
      </Row>
      <Row gutter={16}>
        <Col span={12}>
          <Card title="月度盈亏">
            <ReactECharts option={chartOption} style={{ height: 300 }} />
          </Card>
        </Col>
        <Col span={12}>
          <Card title="盈亏分布">
            <ReactECharts option={distributionOption} style={{ height: 300 }} />
          </Card>
        </Col>
      </Row>
    </div>
  )
}

import { Card, Row, Col, Statistic, Table, Tag, Spin } from 'antd'
import ReactECharts from 'echarts-for-react'
import { useState, useEffect } from 'react'
import { tTradeApi, positionApi } from '@/api'
import PageHeader from '@/components/PageHeader'
import type { TTradePair, Position } from '@/types'

export default function TAnalysis() {
  const [tPairs, setTPairs] = useState<TTradePair[]>([])
  const [positions, setPositions] = useState<Position[]>([])
  const [loading, setLoading] = useState(true)

  const loadData = async () => {
    try {
      const [pairsData, positionsData] = await Promise.all([
        tTradeApi.getTTradePairs(),
        positionApi.getPositions(),
      ])
      setTPairs(pairsData || [])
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

  const totalTPnl = tPairs.reduce((sum, p) => sum + p.t_pnl, 0)
  const totalTCount = tPairs.length
  const successCount = tPairs.filter(p => p.t_pnl > 0).length
  const winRate = totalTCount > 0 ? (successCount / totalTCount) * 100 : 0

  const tByDate = tPairs.reduce((acc, p) => {
    if (!acc[p.t_date]) {
      acc[p.t_date] = 0
    }
    acc[p.t_date] += p.t_pnl
    return acc
  }, {} as Record<string, number>)

  const sortedDates = Object.keys(tByDate).sort()
  let cumulative = 0
  const cumulativeData = sortedDates.map(date => {
    cumulative += tByDate[date]
    return { date, value: cumulative }
  })

  const tCumulativeOption = {
    tooltip: {
      trigger: 'axis',
      formatter: (params: any) => {
        const p = params[0]
        return `${p.name}<br/>累计做T收益: ${p.value >= 0 ? '+' : ''}${p.value.toFixed(2)}`
      }
    },
    xAxis: {
      type: 'category',
      data: cumulativeData.map(d => d.date),
    },
    yAxis: {
      type: 'value',
    },
    series: [
      {
        name: '累计做T收益',
        data: cumulativeData.map(d => d.value),
        type: 'line',
        smooth: true,
        areaStyle: {
          color: 'rgba(82, 196, 26, 0.2)',
        },
        lineStyle: {
          color: '#52c41a',
        },
      },
    ],
  }

  const columns = [
    {
      title: '股票代码',
      dataIndex: 'stock_code',
      key: 'stock_code',
    },
    {
      title: '做T日期',
      dataIndex: 't_date',
      key: 't_date',
    },
    {
      title: '做T数量',
      dataIndex: 't_quantity',
      key: 't_quantity',
    },
    {
      title: '做T盈亏',
      dataIndex: 't_pnl',
      key: 't_pnl',
      render: (v: number) => (
        <span style={{ color: v >= 0 ? 'green' : 'red' }}>
          {v >= 0 ? '+' : ''}{v.toFixed(2)}
        </span>
      ),
    },
    {
      title: '成本降低',
      dataIndex: 't_cost',
      key: 't_cost',
      render: (v: number) => <Tag color="green">{(v * 100).toFixed(2)}%</Tag>,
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
      <PageHeader title="做T分析" onReload={loadData} />
      <Row gutter={16} style={{ marginBottom: 16 }}>
        <Col span={6}>
          <Card>
            <Statistic
              title="累计做T收益"
              value={totalTPnl}
              precision={2}
              valueStyle={{ color: totalTPnl >= 0 ? '#52c41a' : '#f5222d' }}
              suffix="CNY"
            />
          </Card>
        </Col>
        <Col span={6}>
          <Card>
            <Statistic
              title="做T次数"
              value={totalTCount}
              valueStyle={{ color: '#1890ff' }}
            />
          </Card>
        </Col>
        <Col span={6}>
          <Card>
            <Statistic
              title="成功次数"
              value={successCount}
              valueStyle={{ color: '#52c41a' }}
            />
          </Card>
        </Col>
        <Col span={6}>
          <Card>
            <Statistic
              title="做T胜率"
              value={winRate}
              precision={1}
              suffix="%"
              valueStyle={{ color: '#52c41a' }}
            />
          </Card>
        </Col>
      </Row>
      <Row gutter={16} style={{ marginBottom: 16 }}>
        <Col span={12}>
          <Card title="做T收益曲线">
            <ReactECharts option={tCumulativeOption} style={{ height: 300 }} />
          </Card>
        </Col>
        <Col span={12}>
          <Card title="按股票做T统计">
            <Table
              dataSource={positions.filter(p => p.t_count > 0).map(p => ({
                key: p.stock_code,
                stockCode: p.stock_code,
                stockName: p.stock_name,
                tPnl: p.total_t_pnl,
                tCount: p.t_count,
              }))}
              columns={[
                { title: '股票代码', dataIndex: 'stockCode', key: 'stockCode' },
                { title: '股票名称', dataIndex: 'stockName', key: 'stockName' },
                { title: '做T次数', dataIndex: 'tCount', key: 'tCount' },
                {
                  title: '累计做T收益',
                  dataIndex: 'tPnl',
                  key: 'tPnl',
                  render: (v: number) => (
                    <span style={{ color: v >= 0 ? '#52c41a' : '#f5222d' }}>
                      {v >= 0 ? '+' : ''}{v.toFixed(2)}
                    </span>
                  ),
                },
              ]}
              pagination={false}
              size="small"
            />
          </Card>
        </Col>
      </Row>
      <Card title="做T记录">
        <Table columns={columns} dataSource={tPairs} rowKey="id" pagination={{ pageSize: 20 }} />
      </Card>
    </div>
  )
}

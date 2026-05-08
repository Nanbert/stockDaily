import { Card, Row, Col, Statistic, Table, Spin, Calendar, Tooltip } from 'antd'
import ReactECharts from 'echarts-for-react'
import { useState, useEffect } from 'react'
import { tTradeApi, positionApi } from '@/api'
import PageHeader from '@/components/PageHeader'
import type { TTradePair, Position } from '@/types'
import dayjs from 'dayjs'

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

  const dateCellRender = (value: any) => {
    const dateStr = value.format('YYYY-MM-DD')
    const pnl = tByDate[dateStr]
    const dayPairs = tPairs.filter(p => p.t_date === dateStr)

    if (pnl === undefined) {
      return null
    }

    return (
      <Tooltip
        title={
          <div>
            <div style={{ marginBottom: 8, fontWeight: 'bold' }}>{dateStr}</div>
            {dayPairs.map(p => (
              <div key={p.id} style={{ marginBottom: 4 }}>
                {p.stock_code}: {p.t_pnl >= 0 ? '+' : ''}{p.t_pnl.toFixed(2)}
              </div>
            ))}
          </div>
        }
      >
        <div
          style={{
            textAlign: 'right',
            padding: '4px 8px',
            borderRadius: 4,
            backgroundColor: pnl >= 0 ? 'rgba(82, 196, 26, 0.15)' : 'rgba(245, 34, 45, 0.15)',
            color: pnl >= 0 ? '#52c41a' : '#f5222d',
            fontWeight: 'bold',
            fontSize: 12,
          }}
        >
          {pnl >= 0 ? '+' : ''}{pnl.toFixed(0)}
        </div>
      </Tooltip>
    )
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
      <Card title="做T收益日历">
        <Calendar
          cellRender={dateCellRender}
          validRange={[
            dayjs(sortedDates[0] || new Date()),
            dayjs(sortedDates[sortedDates.length - 1] || new Date()),
          ]}
        />
      </Card>
    </div>
  )
}

import { Card, Row, Col, Statistic, Spin, Divider } from 'antd'
import {
  ArrowUpOutlined,
  DollarOutlined,
  RiseOutlined,
  FallOutlined,
  FireOutlined,
  FundOutlined,
  ClockCircleOutlined,
} from '@ant-design/icons'
import { useState, useEffect } from 'react'
import { statsApi, positionApi, tradeSetApi } from '@/api'
import type { BasicStats, Position } from '@/types'
import type { PositionDashboardStats } from '@/api/tradeSet'

interface StockDashboardData {
  tradeSetId: number
  stockName: string
  stockCode: string
  loading: boolean
  stats: PositionDashboardStats | null
}

export default function Dashboard() {
  const [stats, setStats] = useState<BasicStats | null>(null)
  const [positions, setPositions] = useState<Position[]>([])
  const [stockDashboards, setStockDashboards] = useState<StockDashboardData[]>([])
  const [loading, setLoading] = useState(true)

  const loadData = async () => {
    try {
      const [statsData, positionsData, setsData] = await Promise.all([
        statsApi.getBasicStats(),
        positionApi.getPositions(),
        tradeSetApi.getAllTradeSets('OPEN'),
      ])
      setStats(statsData)
      setPositions(positionsData || [])

      // 初始化每个股票的仪表板状态
      const initialDashboards = (setsData || []).map(set => ({
        tradeSetId: set.id,
        stockName: set.stock_name,
        stockCode: set.stock_code,
        loading: true,
        stats: null,
      }))
      setStockDashboards(initialDashboards)

      // 并行加载所有股票的仪表板数据
      await Promise.all(initialDashboards.map(async (dashboard, index) => {
        try {
          const data = await tradeSetApi.getPositionDashboardStats(dashboard.tradeSetId)
          setStockDashboards(prev => {
            const updated = [...prev]
            updated[index] = { ...updated[index], loading: false, stats: data }
            return updated
          })
        } catch (e) {
          console.error(`加载 ${dashboard.stockName} 仪表板数据失败:`, e)
          setStockDashboards(prev => {
            const updated = [...prev]
            updated[index] = { ...updated[index], loading: false }
            return updated
          })
        }
      }))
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

      <Divider style={{ margin: '32px 0' }} />

      {/* 持仓股票详细分析板块 */}
      <div style={{ marginBottom: 32 }}>
        <h2 style={{ marginBottom: 20, fontSize: 20, fontWeight: 600 }}>持仓详细分析</h2>
        {stockDashboards.map((stock) => (
          <Card
            key={stock.tradeSetId}
            title={
              <span style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 16, fontWeight: 600 }}>
                <FundOutlined style={{ color: '#1890ff' }} />
                {stock.stockName}
                <span style={{ fontSize: 14, fontWeight: 400, color: '#999' }}>({stock.stockCode})</span>
              </span>
            }
            style={{ marginBottom: 24 }}
          >
            {stock.loading ? (
              <div style={{ textAlign: 'center', padding: '30px 0' }}>
                <Spin />
              </div>
            ) : stock.stats ? (
              <div>
                {/* 第一行：核心价格数据 */}
                <Row gutter={[16, 16]} style={{ marginBottom: 24 }}>
                  <Col span={6}>
                    <div style={{
                      padding: '16px',
                      borderRadius: 8,
                      background: 'linear-gradient(135deg, #667eea 0%, #764ba2 100%)',
                      color: '#fff',
                      textAlign: 'center',
                    }}>
                      <div style={{ fontSize: 12, opacity: 0.8, marginBottom: 4 }}>当前价格</div>
                      <div style={{ fontSize: 28, fontWeight: 700 }}>¥{stock.stats.currentPrice.toFixed(2)}</div>
                    </div>
                  </Col>
                  <Col span={6}>
                    <div style={{
                      padding: '16px',
                      borderRadius: 8,
                      background: stock.stats.currentProfitRate >= 0
                        ? 'linear-gradient(135deg, #f093fb 0%, #f5576c 100%)'
                        : 'linear-gradient(135deg, #4facfe 0%, #00f2fe 100%)',
                      color: '#fff',
                      textAlign: 'center',
                    }}>
                      <div style={{ fontSize: 12, opacity: 0.8, marginBottom: 4 }}>持仓盈亏</div>
                      <div style={{ fontSize: 28, fontWeight: 700 }}>
                        {stock.stats.currentProfitRate >= 0 ? '+' : ''}{stock.stats.currentProfitRate.toFixed(2)}%
                      </div>
                    </div>
                  </Col>
                  <Col span={6}>
                    <div style={{
                      padding: '16px',
                      borderRadius: 8,
                      background: 'linear-gradient(135deg, #43e97b 0%, #38f9d7 100%)',
                      color: '#fff',
                      textAlign: 'center',
                    }}>
                      <div style={{ fontSize: 12, opacity: 0.8, marginBottom: 4 }}>持仓天数</div>
                      <div style={{ fontSize: 28, fontWeight: 700 }}>{stock.stats.holdDays} 天</div>
                    </div>
                  </Col>
                  <Col span={6}>
                    <div style={{
                      padding: '16px',
                      borderRadius: 8,
                      background: 'linear-gradient(135deg, #fa709a 0%, #fee140 100%)',
                      color: '#fff',
                      textAlign: 'center',
                    }}>
                      <div style={{ fontSize: 12, opacity: 0.8, marginBottom: 4 }}>持仓成本</div>
                      <div style={{ fontSize: 28, fontWeight: 700 }}>¥{stock.stats.avgCost.toFixed(2)}</div>
                    </div>
                  </Col>
                </Row>

                {/* 第二行：涨跌统计 */}
                <Row gutter={[16, 16]} style={{ marginBottom: 24 }}>
                  <Col span={8}>
                    <Card size="small" style={{ height: '100%', borderLeft: '3px solid #52c41a' }}>
                      <Statistic
                        title={
                          <span style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                            <RiseOutlined style={{ color: '#52c41a' }} /> 上涨天数
                          </span>
                        }
                        value={stock.stats.upDays}
                        suffix="天"
                        valueStyle={{ color: '#52c41a', fontWeight: 600 }}
                      />
                    </Card>
                  </Col>
                  <Col span={8}>
                    <Card size="small" style={{ height: '100%', borderLeft: '3px solid #f5222d' }}>
                      <Statistic
                        title={
                          <span style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                            <FallOutlined style={{ color: '#f5222d' }} /> 下跌天数
                          </span>
                        }
                        value={stock.stats.downDays}
                        suffix="天"
                        valueStyle={{ color: '#f5222d', fontWeight: 600 }}
                      />
                    </Card>
                  </Col>
                  <Col span={8}>
                    <Card size="small" style={{ height: '100%', borderLeft: '3px solid #faad14' }}>
                      <Statistic
                        title={
                          <span style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                            <span style={{ color: '#faad14' }}>─</span> 平盘天数
                          </span>
                        }
                        value={stock.stats.flatDays}
                        suffix="天"
                        valueStyle={{ color: '#faad14', fontWeight: 600 }}
                      />
                    </Card>
                  </Col>
                </Row>

                {/* 第三行：连续涨跌统计 */}
                <Row gutter={[16, 16]} style={{ marginBottom: 24 }}>
                  <Col span={12}>
                    <Card size="small" style={{ height: '100%', borderLeft: '3px solid #52c41a', background: 'linear-gradient(135deg, #f6ffed 0%, #d9f7be 100%)' }}>
                      <Statistic
                        title={
                          <span style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                            <RiseOutlined style={{ color: '#52c41a' }} /> 最长连续上涨
                          </span>
                        }
                        value={stock.stats.maxConsecutiveUpDays}
                        suffix="天"
                        valueStyle={{ color: '#52c41a', fontWeight: 700, fontSize: 24 }}
                      />
                    </Card>
                  </Col>
                  <Col span={12}>
                    <Card size="small" style={{ height: '100%', borderLeft: '3px solid #f5222d', background: 'linear-gradient(135deg, #fff2f0 0%, #ffccc7 100%)' }}>
                      <Statistic
                        title={
                          <span style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                            <FallOutlined style={{ color: '#f5222d' }} /> 最长连续下跌
                          </span>
                        }
                        value={stock.stats.maxConsecutiveDownDays}
                        suffix="天"
                        valueStyle={{ color: '#f5222d', fontWeight: 700, fontSize: 24 }}
                      />
                    </Card>
                  </Col>
                </Row>

                {/* 第四行：极值记录 */}
                <Row gutter={[16, 16]}>
                  <Col span={8}>
                    <Card size="small" style={{ height: '100%', borderTop: '3px solid #f5222d' }}>
                      <div style={{ marginBottom: 12, display: 'flex', alignItems: 'center', gap: 8 }}>
                        <FireOutlined style={{ color: '#f5222d', fontSize: 18 }} />
                        <span style={{ fontWeight: 600, color: '#333' }}>期间最高</span>
                      </div>
                      <div style={{ fontSize: 24, fontWeight: 700, color: '#f5222d', marginBottom: 4 }}>
                        ¥{stock.stats.highestPrice.toFixed(2)}
                      </div>
                      <div style={{ fontSize: 12, color: '#999', display: 'flex', alignItems: 'center', gap: 4 }}>
                        <ClockCircleOutlined />
                        {stock.stats.highestPriceDate} · {stock.stats.daysFromHigh} 天前
                      </div>
                    </Card>
                  </Col>
                  <Col span={8}>
                    <Card size="small" style={{ height: '100%', borderTop: '3px solid #52c41a' }}>
                      <div style={{ marginBottom: 12, display: 'flex', alignItems: 'center', gap: 8 }}>
                        <DollarOutlined style={{ color: '#52c41a', fontSize: 18 }} />
                        <span style={{ fontWeight: 600, color: '#333' }}>期间最低</span>
                      </div>
                      <div style={{ fontSize: 24, fontWeight: 700, color: '#52c41a', marginBottom: 4 }}>
                        ¥{stock.stats.lowestPrice.toFixed(2)}
                      </div>
                      <div style={{ fontSize: 12, color: '#999', display: 'flex', alignItems: 'center', gap: 4 }}>
                        <ClockCircleOutlined />
                        {stock.stats.lowestPriceDate} · {stock.stats.daysFromLow} 天前
                      </div>
                    </Card>
                  </Col>
                  <Col span={8}>
                    <Card size="small" style={{ height: '100%', borderTop: '3px solid #1890ff' }}>
                      <div style={{ marginBottom: 12, display: 'flex', alignItems: 'center', gap: 8 }}>
                        <FundOutlined style={{ color: '#1890ff', fontSize: 18 }} />
                        <span style={{ fontWeight: 600, color: '#333' }}>期间最大涨跌幅</span>
                      </div>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                        <div>
                          <div style={{ fontSize: 12, color: '#999', marginBottom: 2 }}>最大涨幅</div>
                          <div style={{ fontSize: 18, fontWeight: 700, color: '#f5222d' }}>
                            +{stock.stats.maxProfitRate.toFixed(2)}%
                          </div>
                        </div>
                        <div style={{ textAlign: 'right' }}>
                          <div style={{ fontSize: 12, color: '#999', marginBottom: 2 }}>最大跌幅</div>
                          <div style={{ fontSize: 18, fontWeight: 700, color: '#52c41a' }}>
                            {stock.stats.maxLossRate.toFixed(2)}%
                          </div>
                        </div>
                      </div>
                    </Card>
                  </Col>
                </Row>
              </div>
            ) : (
              <div style={{ textAlign: 'center', padding: '30px 0', color: '#999' }}>
                暂无数据
              </div>
            )}
          </Card>
        ))}
      </div>

    </div>
  )
}

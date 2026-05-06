import { useState, useEffect } from 'react'
import {
  Card,
  Row,
  Col,
  Select,
  Button,
  Form,
  Space,
  Table,
  Spin,
  Alert,
  Tag,
  Typography,
  Divider,
} from 'antd'
import { ReloadOutlined, BarChartOutlined } from '@ant-design/icons'
import { LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer } from 'recharts'
import { positionApi, stopLossApi, AlgorithmInfo, StopLossResult } from '@/api'
import PageHeader from '@/components/PageHeader'

const { Text } = Typography
const { Option } = Select

interface PositionInfo {
  stock_code: string
  stock_name: string
  current_price: number | null
  avg_cost: number
}

interface AlgorithmData {
  algorithmId: string
  algorithmName: string
  data: StopLossResult[]
  params: {
    lookback_period: number
    multiplier: number
    keep_days: number
  }
}

export default function StopLossLab() {
  const [positions, setPositions] = useState<PositionInfo[]>([])
  const [algorithms, setAlgorithms] = useState<AlgorithmInfo[]>([])
  const [selectedStock, setSelectedStock] = useState<string>('')
  const [selectedAlgorithms, setSelectedAlgorithms] = useState<string[]>(['safety_zone', 'chandelier'])
  const [algorithmData, setAlgorithmData] = useState<AlgorithmData[]>([])
  const [loading, setLoading] = useState(false)
  const [form] = Form.useForm()

  const loadPositions = async () => {
    try {
      const data = await positionApi.getPositions()
      setPositions(data || [])
      if (data && data.length > 0 && !selectedStock) {
        setSelectedStock(data[0].stock_code)
      }
    } catch (e) {
      console.error('加载持仓失败:', e)
    }
  }

  const loadAlgorithms = async () => {
    try {
      const data = await stopLossApi.getStopLossAlgorithms()
      setAlgorithms(data || [])
    } catch (e) {
      console.error('加载算法列表失败:', e)
    }
  }

  useEffect(() => {
    const init = async () => {
      await loadAlgorithms()
      await loadPositions()
    }
    init()
  }, [])

  const loadAlgorithmData = async () => {
    if (!selectedStock || selectedAlgorithms.length === 0) return

    setLoading(true)
    try {
      const values = form.getFieldsValue()
      const results: AlgorithmData[] = []

      for (const algoId of selectedAlgorithms) {
        const algo = algorithms.find(a => a.id === algoId)
        if (!algo) continue

        const data = await stopLossApi.calculateStopLossSeries({
          stock_code: selectedStock,
          algorithm_id: algoId,
          lookback_period: values.lookback_period || algo.default_params.lookback_period,
          multiplier: values.multiplier || algo.default_params.multiplier,
          keep_days: values.keep_days || algo.default_params.keep_days,
        })

        results.push({
          algorithmId: algoId,
          algorithmName: algo.name,
          data: data.filter(d => d.final_stop_loss > 0),
          params: {
            lookback_period: values.lookback_period || algo.default_params.lookback_period,
            multiplier: values.multiplier || algo.default_params.multiplier,
            keep_days: values.keep_days || algo.default_params.keep_days,
          },
        })
      }

      setAlgorithmData(results)
    } catch (e) {
      console.error('加载算法数据失败:', e)
    } finally {
      setLoading(false)
    }
  }

  // 选中股票后自动加载数据
  useEffect(() => {
    if (selectedStock && algorithms.length > 0) {
      loadAlgorithmData()
    }
  }, [selectedStock, algorithms.length])

  const getChartData = () => {
    if (algorithmData.length === 0) return []

    // 以第一个算法的数据为基准（日期和价格）
    const baseData = algorithmData[0].data
    return baseData.map((item, index) => {
      const row: any = {
        date: item.date,
        price: item.current_low,
      }

      algorithmData.forEach(algo => {
        const algoData = algo.data[index]
        if (algoData && algoData.final_stop_loss > 0) {
          row[algo.algorithmId] = algoData.final_stop_loss
        }
      })

      return row
    })
  }

  const getTriggerStats = () => {
    return algorithmData.map(algo => {
      const data = algo.data.filter(d => d.final_stop_loss > 0)
      const triggeredCount = data.filter(d => d.current_low <= d.final_stop_loss).length
      const triggerRate = data.length > 0 ? (triggeredCount / data.length * 100).toFixed(1) : '0'

      // 计算平均止损距离
      const validData = data.filter(d => d.current_low > d.final_stop_loss)
      const avgDistance = validData.length > 0
        ? validData.reduce((sum, d) => sum + (d.current_low - d.final_stop_loss) / d.current_low * 100, 0) / validData.length
        : 0

      return {
        algorithmId: algo.algorithmId,
        algorithmName: algo.algorithmName,
        totalDays: data.length,
        triggeredCount,
        triggerRate,
        avgDistance: avgDistance.toFixed(2),
      }
    })
  }

  const chartColors: Record<string, string> = {
    safety_zone: '#52c41a',
    atr: '#1890ff',
    moving_average: '#faad14',
    chandelier: '#722ed1',
  }

  const statsColumns = [
    {
      title: '算法',
      dataIndex: 'algorithmName',
      key: 'algorithmName',
      width: 140,
      render: (name: string, record: any) => (
        <Space>
          <Tag color={chartColors[record.algorithmId] || 'default'}>{name}</Tag>
        </Space>
      ),
    },
    {
      title: '统计天数',
      dataIndex: 'totalDays',
      key: 'totalDays',
      width: 100,
      align: 'center' as const,
    },
    {
      title: '触发次数',
      dataIndex: 'triggeredCount',
      key: 'triggeredCount',
      width: 100,
      align: 'center' as const,
      render: (v: number) => (
        <span style={{ color: v > 0 ? '#ff4d4f' : 'inherit', fontWeight: 'bold' }}>{v}</span>
      ),
    },
    {
      title: '触发率',
      dataIndex: 'triggerRate',
      key: 'triggerRate',
      width: 100,
      align: 'center' as const,
      render: (v: string) => `${v}%`,
    },
    {
      title: '平均止损距离',
      dataIndex: 'avgDistance',
      key: 'avgDistance',
      width: 120,
      align: 'center' as const,
      render: (v: string) => `${v}%`,
    },
  ]

  return (
    <div>
      <PageHeader
        title="算法对比实验室"
        extra={
          <Button
            icon={<ReloadOutlined />}
            onClick={loadAlgorithmData}
            loading={loading}
          >
            重新计算
          </Button>
        }
      />

      <Card style={{ marginBottom: 16 }}>
        <Row gutter={24} align="middle">
          <Col span={8}>
            <Form form={form} layout="inline">
              <Form.Item label="选择股票" style={{ marginBottom: 0 }}>
                <Select
                  style={{ width: 240 }}
                  value={selectedStock}
                  onChange={setSelectedStock}
                  placeholder="请选择持仓股票"
                >
                  {positions.map(p => (
                    <Option key={p.stock_code} value={p.stock_code}>
                      {p.stock_name} ({p.stock_code})
                    </Option>
                  ))}
                </Select>
              </Form.Item>
            </Form>
          </Col>
          <Col span={16}>
            <Space>
              <Text type="secondary">选择算法（可多选）：</Text>
              {algorithms.map(algo => (
                <Tag.CheckableTag
                  key={algo.id}
                  checked={selectedAlgorithms.includes(algo.id)}
                  onChange={checked => {
                    if (checked) {
                      setSelectedAlgorithms([...selectedAlgorithms, algo.id])
                    } else {
                      setSelectedAlgorithms(selectedAlgorithms.filter(id => id !== algo.id))
                    }
                  }}
                >
                  <span style={{ color: chartColors[algo.id] }}>●</span> {algo.name}
                </Tag.CheckableTag>
              ))}
            </Space>
          </Col>
        </Row>
      </Card>

      <Spin spinning={loading}>
        {algorithmData.length > 0 && (
          <>
            {/* 对比图表 */}
            <Card
              title={
                <Space>
                  <BarChartOutlined />
                  <span>止损价走势图</span>
                </Space>
              }
              style={{ marginBottom: 16 }}
              extra={
                <Text type="secondary">
                  {positions.find(p => p.stock_code === selectedStock)?.stock_name}
                </Text>
              }
            >
              <ResponsiveContainer width="100%" height={400}>
                <LineChart data={getChartData()} margin={{ top: 20, right: 30, left: 20, bottom: 20 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#f0f0f0" />
                  <XAxis dataKey="date" tick={{ fontSize: 11 }} />
                  <YAxis tick={{ fontSize: 11 }} domain={['auto', 'auto']} />
                  <Tooltip />
                  <Legend />
                  <Line
                    type="monotone"
                    dataKey="price"
                    stroke="#333"
                    strokeWidth={2}
                    name="实际价格"
                    dot={false}
                  />
                  {algorithmData.map(algo => (
                    <Line
                      key={algo.algorithmId}
                      type="monotone"
                      dataKey={algo.algorithmId}
                      stroke={chartColors[algo.algorithmId]}
                      strokeWidth={2}
                      name={algo.algorithmName}
                      dot={false}
                    />
                  ))}
                </LineChart>
              </ResponsiveContainer>
            </Card>

            {/* 统计对比表 */}
            <Card title="效果对比统计" style={{ marginBottom: 16 }}>
              <Table
                columns={statsColumns}
                dataSource={getTriggerStats()}
                rowKey="algorithmId"
                pagination={false}
              />
            </Card>

            {/* 各算法参数说明 */}
            <Card title="各算法参数配置">
              <Row gutter={16}>
                {algorithmData.map(algo => {
                  const algoInfo = algorithms.find(a => a.id === algo.algorithmId)
                  return (
                    <Col span={8} key={algo.algorithmId}>
                      <Card
                        size="small"
                        title={
                          <Space>
                            <Tag color={chartColors[algo.algorithmId]}>{algo.algorithmName}</Tag>
                          </Space>
                        }
                      >
                        <div style={{ fontSize: '13px', color: '#666' }}>
                          {algoInfo?.description}
                        </div>
                        <Divider style={{ margin: '12px 0' }} />
                        <Row gutter={8}>
                          <Col span={8}>
                            <Text type="secondary" style={{ fontSize: '12px' }}>回溯期</Text>
                            <div style={{ fontWeight: 'bold' }}>{algo.params.lookback_period} 天</div>
                          </Col>
                          <Col span={8}>
                            <Text type="secondary" style={{ fontSize: '12px' }}>倍数</Text>
                            <div style={{ fontWeight: 'bold' }}>{algo.params.multiplier} 倍</div>
                          </Col>
                          <Col span={8}>
                            <Text type="secondary" style={{ fontSize: '12px' }}>保持期</Text>
                            <div style={{ fontWeight: 'bold' }}>{algo.params.keep_days} 天</div>
                          </Col>
                        </Row>
                      </Card>
                    </Col>
                  )
                })}
              </Row>
            </Card>
          </>
        )}

        {algorithmData.length === 0 && !loading && (
          <Alert
            message="暂无数据"
            description="请先在左侧选择持仓股票，系统将自动计算并对比各算法的止损效果。"
            type="info"
            showIcon
          />
        )}
      </Spin>
    </div>
  )
}

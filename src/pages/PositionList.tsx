import { Table, Button, message, Spin, Card, Row, Col, Modal, Form, InputNumber, Typography, Space, List } from 'antd'
import { ReloadOutlined } from '@ant-design/icons'
import { useState, useEffect } from 'react'
import { stopLossApi, AlgorithmInfo, positionApi } from '@/api'
import type { Position } from '@/types'
import PageHeader from '@/components/PageHeader'
import InvestmentTree from '@/components/game/InvestmentTree'
import { useGameSettings } from '@/store/gameSettingsStore'
import { usePriceStore } from '@/stores'
import dayjs from 'dayjs'

const { Title, Paragraph, Text } = Typography

// 算法颜色映射
const algoColors: Record<string, string> = {
  safety_zone: '#52c41a',
  chandelier: '#722ed1',
}

interface AlgorithmStopLoss {
  algorithm_id: string
  algorithm_name: string
  stop_loss_price: number
  triggered: boolean
  stop_loss_distance_pct: number
}

interface PositionStopLoss {
  stock_code: string
  stock_name: string
  current_price: number
  date: string
  algorithms: AlgorithmStopLoss[]
}

// 渲染止损价格单元格
const renderStopLossCell = (value: number, triggered: boolean, color?: string) => (
  <span style={{
    color: triggered ? 'white' : 'inherit',
    backgroundColor: triggered ? '#ff4d4f' : color ? `${color}15` : 'transparent',
    border: color ? `1px solid ${color}30` : 'none',
    padding: '4px 12px',
    borderRadius: '4px',
    display: 'inline-block',
    minWidth: '70px',
    textAlign: 'center',
    fontWeight: 'bold',
  }}>
    {value > 0 ? value.toFixed(2) : '-'}
  </span>
)

// 表格列定义 - 根据算法动态生成
const getStockColumns = (algorithms: AlgorithmInfo[], prices?: Record<string, { price: number }>) => [
  {
    title: '股票',
    key: 'stock',
    width: 160,
    render: (_: any, record: PositionStopLoss) => (
      <div>
        <div style={{ fontWeight: 'bold', fontSize: '14px' }}>{record.stock_name}</div>
        <div style={{ color: '#666', fontSize: '12px' }}>{record.stock_code}</div>
      </div>
    ),
  },
  {
    title: '日期',
    dataIndex: 'date',
    key: 'date',
    width: 120,
  },
  {
    title: '当前价格/收盘价',
    dataIndex: 'current_price',
    key: 'current_price',
    width: 160,
    render: (_: any, record: PositionStopLoss) => {
      const cachedPrice = prices?.[record.stock_code]?.price
      const displayPrice = cachedPrice ?? record.current_price
      return <span style={{ fontWeight: 'bold', fontSize: '16px' }}>{displayPrice ? displayPrice.toFixed(2) : '--'}</span>
    },
  },
  ...algorithms.map(algo => ({
    title: algo.name,
    dataIndex: `algo_${algo.id}`,
    key: algo.id,
    width: 160,
    render: (_: any, record: PositionStopLoss) => {
      const algoData = record.algorithms.find(a => a.algorithm_id === algo.id)
      if (!algoData) return '-'
      return renderStopLossCell(algoData.stop_loss_price, algoData.triggered, algoColors[algo.id])
    },
  })),
]

// 计算投资树等级
const calculateTreeLevel = (position: Position, prices?: Record<string, { price: number }>) => {
  const effectivePrice = prices?.[position.stock_code]?.price ?? position.current_price
  const profitRate = effectivePrice
    ? (effectivePrice - position.avg_cost) / position.avg_cost
    : 0

  const profit_score = Math.min(Math.max(profitRate * 5 * 100, 0), 100)
  const t_net_success = 2 * position.t_success_count - position.t_count
  const t_score = t_net_success > 0 ? Math.min(t_net_success * 10, 100) : 0

  let hold_days = 0
  if (position.first_buy_date) {
    const start = new Date(position.first_buy_date)
    const now = new Date()
    hold_days = Math.floor((now.getTime() - start.getTime()) / (1000 * 60 * 60 * 24))
  }
  const time_score = Math.min(hold_days * 1.33, 100)

  const total_score = profit_score * 0.5 + t_score * 0.3 + time_score * 0.2

  let level = 1
  if (total_score > 20) level = 2
  if (total_score > 40) level = 3
  if (total_score > 60) level = 4
  if (total_score > 80) level = 5

  return {
    level,
    state: {
      tree_level: level,
      total_score,
      profit_score,
      t_score,
      time_score,
      hold_days,
      t_success_count: position.t_success_count,
      profit_rate: profitRate,
    },
  }
}

export default function PositionList() {
  const [stopLossData, setStopLossData] = useState<PositionStopLoss[]>([])
  const [algorithms, setAlgorithms] = useState<AlgorithmInfo[]>([])
  const [stopLossLoading, setStopLossLoading] = useState(false)
  const [algoModalVisible, setAlgoModalVisible] = useState(false)
  const [selectedAlgorithmId, setSelectedAlgorithmId] = useState<string>('')
  const [form] = Form.useForm()

  const treeEnabled = useGameSettings(s => s.treeEnabled)
  const settingsLoaded = useGameSettings(s => s.loaded)
  const loadSettings = useGameSettings(s => s.load)
  const [treeMap, setTreeMap] = useState<Record<string, any>>({})
  const prices = usePriceStore(s => s.prices)

  useEffect(() => {
    if (!settingsLoaded) {
      loadSettings()
    }
  }, [settingsLoaded, loadSettings])

  // 加载持仓数据用于计算树状态
  useEffect(() => {
    if (!treeEnabled) return
    positionApi.getPositions().then(data => {
      const nextTreeMap: Record<string, any> = {}
      data?.forEach(pos => {
        const { level, state } = calculateTreeLevel(pos, prices)
        nextTreeMap[pos.stock_code] = { ...state, tree_level: level }
      })
      setTreeMap(nextTreeMap)
    })
  }, [treeEnabled, prices])

  const loadAlgorithms = async () => {
    try {
      const data = await stopLossApi.getStopLossAlgorithms()
      setAlgorithms(data || [])
    } catch (e) {
      console.error('加载算法列表失败:', e)
    }
  }

  // 获取当前选中的算法
  const selectedAlgorithm = algorithms.find(a => a.id === selectedAlgorithmId)

  // 算法详细说明
  const algorithmDetails: Record<string, {
    title: string
    source: string
    sourceDesc: string
    idea: string
    steps: { title: string; content: string }[]
    params: { name: string; unit: string; default: string; desc: string }[]
  }> = {
    safety_zone: {
      title: '安全地带止损',
      source: '《走进我的交易室》（Come Into My Trading Room）',
      sourceDesc: '由亚历山大·埃尔德博士（Dr. Alexander Elder）提出，是一种基于价格波动统计的动态止损方法。',
      idea: '安全地带止损的核心思想是：通过分析历史下穿行为，估算出股价正常波动的"噪声"范围，然后将止损设置在这个噪声范围之外，从而避免被正常波动洗出局。',
      steps: [
        {
          title: '步骤1：计算每日下穿点数',
          content: '对于每一天，计算当日最低价与前一日最低价的差值。如果当日最低价 < 前一日最低价，这个差值就是"下穿点数"；如果当日没有下穿，则下穿点数为0。'
        },
        {
          title: '步骤2：计算回溯期内的下穿均值',
          content: '在回溯期（默认10天）内，统计所有下穿点数的总和，以及发生下穿的天数。下穿均值 = 下穿点数总和 / 下穿天数。这个均值代表了股价正常波动的"噪声水平"。'
        },
        {
          title: '步骤3：计算原始止损价',
          content: '原始止损价 = 前一日最低价 - 倍数 × 下穿均值。倍数默认是2倍，意思是：止损设置在正常噪声范围的2倍之外，这样就不容易被正常波动触发。'
        },
        {
          title: '步骤4：止损价保持（不下移）',
          content: '在保持期（默认3天）内，止损价只上移不下移。如果新计算的止损价比前一天的止损价低，就继续使用前一天的止损价。这样可以避免股价短期下跌时止损价跟着不断下移，锁定部分利润。'
        },
      ],
      params: [
        {
          name: '回溯期',
          unit: '天',
          default: '10',
          desc: '统计历史下穿数据的时间窗口。越长越平滑，但反应越慢；太短则容易受异常值影响。'
        },
        {
          name: '倍数',
          unit: '倍',
          default: '2',
          desc: '止损距离的放大倍数。倍数越大，止损越远，越不容易被触发，但亏损可能更大；倍数越小，止损越近，越容易被触发。'
        },
        {
          name: '保持期',
          unit: '天',
          default: '3',
          desc: '止损价不允许下移的天数。在此期间，止损价只上移不下移，有助于锁定利润，避免被短期波动洗出。'
        },
      ]
    },
    chandelier: {
      title: '吊灯式止损（Chandelier Exit / 倒挂式离场系统）',
      source: '《通向财务自由之路》（Trade Your Way to Financial Freedom）',
      sourceDesc: '由 Chuck LeBeau 开发，Van K. Tharp 在《通向财务自由之路》中介绍，是一种基于波动率的追踪止损方法。',
      idea: '吊灯式止损的核心思想是：止损价像吊灯一样挂在趋势最高点下方，只上移不下移，天然具有追踪止损特性。多头公式：止损价 = N日最高价 - 系数 × ATR(N)；空头公式：止损价 = N日最低价 + 系数 × ATR(N)。波动率上升时止损自动放宽，波动率下降时止损自动收紧。',
      steps: [
        {
          title: '步骤1：计算真实波幅（TR）',
          content: '真实波幅取以下三个值中的最大值：1）当日最高价与最低价的差值；2）当日最高价与前一日收盘价的绝对差值；3）当日最低价与前一日收盘价的绝对差值。'
        },
        {
          title: '步骤2：计算平均真实波幅（ATR）',
          content: '在回溯期（默认22天）内，计算所有真实波幅（TR）的平均值，得到平均真实波幅（ATR）。ATR 代表了股价的波动率水平。'
        },
        {
          title: '步骤3：计算吊灯式止损价',
          content: '止损价 = 回溯期内的最高价 - 倍数 × ATR。默认倍数为3倍，意思是：止损设置在最高点下方3倍ATR的位置，这个距离足够容纳正常波动。'
        },
        {
          title: '步骤4：追踪止损（只上移不下移）',
          content: '吊灯止损天然具有只上移不下移的特性。如果新计算的止损价低于之前的止损价，就继续使用之前的止损价。这样随着股价不断上涨，止损价也不断上移，锁定利润。'
        },
      ],
      params: [
        {
          name: '回溯期',
          unit: '天',
          default: '22',
          desc: '计算最高价和ATR的历史天数。书中推荐22天，大致相当于一个交易月的时间。'
        },
        {
          name: '倍数',
          unit: '倍',
          default: '3',
          desc: '止损距离 = ATR × 倍数。书中推荐3倍，这个系数经过大量实盘验证，既能过滤噪声，又不会让利润回吐过多。'
        },
        {
          name: '保持期',
          unit: '天',
          default: '0',
          desc: '额外锁定利润天数。吊灯止损本身已只上移不下移，因此默认保持期为0，可根据需要设置。'
        },
      ]
    }
  }

  const loadAllStopLossAdvices = async () => {
    setStopLossLoading(true)
    try {
      const values = form.getFieldsValue()
      const lookbackDays = values.lookback_period || undefined
      const multiplier = values.multiplier || undefined
      const keepDays = values.keep_days || undefined

      // 并行加载所有算法的止损数据
      const results = await Promise.all(
        algorithms.map(algo =>
          stopLossApi.getAllPositionStopLoss({
            algorithm: algo.id,
            lookbackDays,
            multiplier,
            keepDays,
          }).catch(e => {
            console.error(`加载算法 ${algo.name} 失败:`, e)
            return []
          })
        )
      )

      // 将所有算法数据按股票分组
      const stockMap = new Map<string, PositionStopLoss>()

      algorithms.forEach((algo, index) => {
        const algoResults = results[index]
        algoResults.forEach(sz => {
          if (!stockMap.has(sz.stock_code)) {
            const displayPrice = prices[sz.stock_code]?.price ?? sz.current_price
            stockMap.set(sz.stock_code, {
              stock_code: sz.stock_code,
              stock_name: sz.stock_name,
              current_price: displayPrice,
              date: dayjs().format('YYYY-MM-DD'),
              algorithms: [],
            })
          }

          const stock = stockMap.get(sz.stock_code)!
          const effectivePrice = prices[sz.stock_code]?.price ?? sz.current_price
          stock.algorithms.push({
            algorithm_id: algo.id,
            algorithm_name: algo.name,
            stop_loss_price: sz.stop_loss_price,
            triggered: effectivePrice <= sz.stop_loss_price,
            stop_loss_distance_pct: sz.stop_loss_distance_pct,
          })
        })
      })

      setStopLossData(Array.from(stockMap.values()))
    } catch (e) {
      console.error('加载止损建议失败:', e)
      message.error('加载止损建议失败')
    } finally {
      setStopLossLoading(false)
    }
  }

  useEffect(() => {
    const init = async () => {
      await loadAlgorithms()
    }
    init()
  }, [])

  // 参数加载完成后自动加载止损数据（默认使用安全地带的参数）
  useEffect(() => {
    if (algorithms.length > 0) {
      const safetyZone = algorithms.find(a => a.id === 'safety_zone')
      if (safetyZone) {
        form.setFieldsValue({
          lookback_period: safetyZone.default_params.lookback_period,
          multiplier: safetyZone.default_params.multiplier,
          keep_days: safetyZone.default_params.keep_days,
        })
        loadAllStopLossAdvices()
      }
    }
  }, [algorithms.length, prices])


  const handleApplyParams = () => {
    loadAllStopLossAdvices()
    setAlgoModalVisible(false)
    message.success('参数已应用')
  }

  // 点击算法卡片，打开详情 Modal
  const handleAlgorithmClick = (algoId: string) => {
    setSelectedAlgorithmId(algoId)
    const algo = algorithms.find(a => a.id === algoId)
    if (algo) {
      form.setFieldsValue({
        lookback_period: algo.default_params.lookback_period,
        multiplier: algo.default_params.multiplier,
        keep_days: algo.default_params.keep_days,
      })
    }
    setAlgoModalVisible(true)
  }

  if (stopLossData.length === 0 && !stopLossLoading) {
    return (
      <div style={{ textAlign: 'center', padding: 100, color: '#999' }}>
        暂无持仓数据
      </div>
    )
  }

  return (
    <div>
      <PageHeader
        title="止损监控"
        onReload={loadAllStopLossAdvices}
        extra={
          <Button icon={<ReloadOutlined />} onClick={loadAllStopLossAdvices} loading={stopLossLoading}>
            刷新止损
          </Button>
        }
      />


      {/* 算法说明 - 卡片样式从上到下排开 */}
      <Card title="止损算法说明" style={{ marginBottom: 16 }}>
        <Row gutter={[16, 16]}>
          {algorithms.map(algo => (
            <Col span={24} key={algo.id}>
              <Card
                hoverable
                onClick={() => handleAlgorithmClick(algo.id)}
                style={{ cursor: 'pointer' }}
                styles={{ body: { padding: '16px' } }}
              >
                <div style={{ display: 'flex', alignItems: 'center', marginBottom: '8px' }}>
                  <span style={{
                    display: 'inline-block',
                    width: '10px',
                    height: '10px',
                    borderRadius: '50%',
                    backgroundColor: algoColors[algo.id] || '#999',
                    marginRight: '10px',
                  }} />
                  <span style={{ fontSize: '16px', fontWeight: 'bold' }}>{algo.name}</span>
                </div>
                <div style={{ fontSize: '13px', color: '#666', lineHeight: '1.6', marginLeft: '20px' }}>
                  {algo.description}
                </div>
                <div style={{ fontSize: '12px', color: '#999', marginLeft: '20px', marginTop: '8px' }}>
                  回溯期 {algo.default_params.lookback_period} 天 ·
                  倍数 {algo.default_params.multiplier} 倍 ·
                  保持期 {algo.default_params.keep_days} 天
                </div>
                {algo.source && (
                  <div style={{ fontSize: '12px', color: '#1890ff', marginLeft: '20px', marginTop: '8px' }}>
                    来源：{algo.source}
                  </div>
                )}
              </Card>
            </Col>
          ))}
        </Row>
      </Card>

      {/* 每只股票单独一块 */}
      <Spin spinning={stopLossLoading}>
        <Row gutter={[16, 16]}>
          {stopLossData.map(stock => (
            <Col span={24} key={stock.stock_code}>
              <Card
                title={
                  <span style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                    {treeEnabled && treeMap[stock.stock_code] && (
                      <InvestmentTree
                        level={treeMap[stock.stock_code].tree_level}
                        size={28}
                        profitRate={treeMap[stock.stock_code].profit_rate}
                        treeState={treeMap[stock.stock_code]}
                      />
                    )}
                    <div>
                      <span style={{ fontSize: '18px', fontWeight: 'bold' }}>{stock.stock_name}</span>
                      <span style={{ color: '#999', marginLeft: '8px', fontSize: '14px' }}>{stock.stock_code}</span>
                    </div>
                    {(() => {
                      const triggeredAlgos = stock.algorithms.filter(a => a.triggered)
                      if (triggeredAlgos.length === 0) return null
                      return (
                        <>
                          <span style={{
                            marginLeft: '12px',
                            padding: '2px 8px',
                            background: '#ff4d4f',
                            color: 'white',
                            borderRadius: '4px',
                            fontSize: '12px',
                          }}>
                            已触发止损 ({triggeredAlgos.length}个算法)
                          </span>
                          <div style={{ marginTop: '8px' }}>
                            {triggeredAlgos.map(algo => (
                              <span key={algo.algorithm_id} style={{
                                fontSize: '12px',
                                color: '#ff4d4f',
                                marginRight: '12px',
                              }}>
                                ● {algo.algorithm_name}: {algo.stop_loss_price.toFixed(2)}
                              </span>
                            ))}
                          </div>
                        </>
                      )
                    })()}
                  </span>
                }
              >
                <Table
                  columns={getStockColumns(algorithms, prices)}
                  dataSource={[stock]}
                  rowKey="stock_code"
                  pagination={false}
                  showHeader={true}
                  bordered={false}
                  size="small"
                />
              </Card>
            </Col>
          ))}
        </Row>
      </Spin>

      {/* 算法详细说明和参数设置 Modal */}
      <Modal
        title={`${selectedAlgorithm?.name || '算法'} - 详细说明与参数设置`}
        open={algoModalVisible}
        onCancel={() => setAlgoModalVisible(false)}
        onOk={handleApplyParams}
        okText="应用参数并计算"
        width={720}
      >
        {selectedAlgorithm && algorithmDetails[selectedAlgorithm.id] && (
          <div style={{ marginBottom: '24px' }}>
            <Title level={4}>一、算法来源</Title>
            <Paragraph>
              本算法来自经典交易书籍 {algorithmDetails[selectedAlgorithm.id].source}，
              {algorithmDetails[selectedAlgorithm.id].sourceDesc}
            </Paragraph>

            <Title level={4}>二、算法核心思想</Title>
            <Paragraph>
              {algorithmDetails[selectedAlgorithm.id].idea}
            </Paragraph>

            <Title level={4}>三、详细计算步骤</Title>
            <List
              bordered
              dataSource={algorithmDetails[selectedAlgorithm.id].steps}
              renderItem={(item: any, index: number) => (
                <List.Item>
                  <div>
                    <div style={{ fontWeight: 'bold', marginBottom: '4px' }}>
                      {index + 1}. {item.title}
                    </div>
                    <div style={{ fontSize: '13px', color: '#666', lineHeight: '1.6' }}>
                      {item.content}
                    </div>
                  </div>
                </List.Item>
              )}
            />

            <Title level={4} style={{ marginTop: '24px' }}>四、参数说明</Title>
            <List
              bordered
              dataSource={algorithmDetails[selectedAlgorithm.id].params}
              renderItem={(item: any) => (
                <List.Item>
                  <Space>
                    <Text strong style={{ width: '80px' }}>{item.name}</Text>
                    <Text type="secondary" style={{ width: '80px' }}>默认{item.default}{item.unit}</Text>
                    <Text style={{ flex: 1, fontSize: '13px', color: '#666' }}>{item.desc}</Text>
                  </Space>
                </List.Item>
              )}
            />

            <Title level={4} style={{ marginTop: '24px' }}>五、参数设置</Title>
            <Form
              form={form}
              layout="horizontal"
              labelCol={{ span: 8 }}
              wrapperCol={{ span: 16 }}
            >
              <Form.Item
                name="lookback_period"
                label="回溯期（天）"
                rules={[{ required: true, message: '请输入回溯期' }]}
              >
                <InputNumber min={5} max={60} style={{ width: '100%' }} />
              </Form.Item>
              <Form.Item
                name="multiplier"
                label="倍数"
                rules={[{ required: true, message: '请输入倍数' }]}
              >
                <InputNumber min={0.5} max={5} step={0.1} style={{ width: '100%' }} />
              </Form.Item>
              <Form.Item
                name="keep_days"
                label="保持期（天）"
                rules={[{ required: true, message: '请输入保持期' }]}
              >
                <InputNumber min={0} max={10} style={{ width: '100%' }} />
              </Form.Item>
            </Form>

            <div style={{ marginTop: '16px', padding: '12px', background: '#e6f7ff', borderRadius: '4px' }}>
              <Text type="warning" style={{ fontSize: '13px' }}>
                <strong>提示：</strong> 修改参数后点击"应用参数并计算"，系统会使用新参数重新计算所有持仓股票的止损价。
              </Text>
            </div>
          </div>
        )}
      </Modal>

    </div>
  )
}

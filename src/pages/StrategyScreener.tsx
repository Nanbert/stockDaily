import { useState, useEffect, useCallback } from 'react'
import {
  Card,
  Tabs,
  Table,
  Button,
  Space,
  Tag,
  message,
  Modal,
  AutoComplete,
  Input,
  Row,
  Col,
  Progress,
  Empty,
  Popconfirm,
  Typography,
  Descriptions,
} from 'antd'
import {
  RocketOutlined,
  ReloadOutlined,
  PlusOutlined,
  DeleteOutlined,
  ArrowUpOutlined,
  ArrowDownOutlined,
  MinusOutlined,
  FundProjectionScreenOutlined,
  InfoCircleOutlined,
  BulbOutlined,
} from '@ant-design/icons'
import { screenerApi } from '@/api'
import { searchStocks } from '@/data/stockList'
import type {
  Watchlist,
  StrategyInfo,
  StrategyResult,
  StrategyStockResult,
} from '@/types'

const { Text, Paragraph } = Typography

// 策略详细配置
const STRATEGY_DETAILS = {
  momentum: {
    id: 'momentum',
    name: '动量策略',
    shortDesc: '强者恒强，选择60日价格动量最高的股票。',
    category: 'trend',
    formula: '动量 = (最新收盘价 - 60日前收盘价) / 60日前收盘价 × 100%',
    signalRules: [
      '动量 > 10% → 买入信号（信号强度根据动量大小计算）',
      '动量 < -10% → 卖出信号（信号强度根据动量绝对值计算）',
      '其余情况 → 观望信号',
    ],
    advantages: ['趋势跟踪效果好', '适合牛市环境', '捕捉主升浪'],
    disadvantages: ['震荡市容易反复止损', '滞后于价格拐点'],
    suitableScene: '适合趋势跟踪型投资者，在牛市或结构性行情中效果最佳',
  },
  mean_reversion: {
    id: 'mean_reversion',
    name: '均值回归策略',
    shortDesc: 'RSI超卖时买入，期待价格回归均值。',
    category: 'reversal',
    formula: 'RSI = 100 - 100 / (1 + 平均上涨幅度/平均下跌幅度)',
    signalRules: [
      'RSI < 30 且 20日动量在(-20%, 0%)区间 → 买入信号（超卖但未极端下跌）',
      'RSI > 70 → 卖出信号（超买）',
      '其余情况 → 观望信号',
    ],
    advantages: ['逆向思维胜率高', '震荡市表现优异', '适合抄底'],
    disadvantages: ['趋势市可能过早入场', '需要耐心持有等待回归'],
    suitableScene: '适合震荡市场中的逆向投资者，在板块轮动行情中表现突出',
  },
  low_volatility: {
    id: 'low_volatility',
    name: '低波动策略',
    shortDesc: '选择波动率最低的股票，防御型配置。',
    category: 'risk',
    formula: '年化波动率 = 日收益率标准差 × √252 × 100%',
    signalRules: [
      '年化波动率 < 15% → 买入信号（波动率越低强度越高）',
      '年化波动率 > 40% → 卖出信号（风险过高）',
      '其余情况 → 观望信号',
    ],
    advantages: ['防御性强，回撤小', '熊市中相对抗跌', '持仓体验好'],
    disadvantages: ['牛市中可能跑输指数', '收益相对有限'],
    suitableScene: '适合风险厌恶型投资者，在震荡市或熊市中作为防御性配置',
  },
}

const STRATEGY_CONFIG: StrategyInfo[] = Object.values(STRATEGY_DETAILS).map(s => ({
  id: s.id,
  name: s.name,
  description: s.shortDesc,
  category: s.category,
}))

// 缓存过期时间（15分钟）
const CACHE_EXPIRE_MS = 15 * 60 * 1000

interface StrategyCacheItem {
  data: StrategyResult
  timestamp: number
}

export default function StrategyScreener() {
  const [watchlist, setWatchlist] = useState<Watchlist[]>([])
  const [currentStrategy, setCurrentStrategy] = useState<string>('momentum')
  // 多策略结果缓存
  const [strategyResults, setStrategyResults] = useState<Record<string, StrategyCacheItem>>({})
  const [loading, setLoading] = useState(false)
  const [addModalVisible, setAddModalVisible] = useState(false)
  const [newStockCode, setNewStockCode] = useState('')
  const [newStockName, setNewStockName] = useState('')
  const [stockOptions, setStockOptions] = useState<{ value: string; label: string }[]>([])
  const [detailModalVisible, setDetailModalVisible] = useState(false)
  const [selectedStrategy, setSelectedStrategy] = useState<string | null>(null)

  // 搜索股票
  const handleStockSearch = (value: string) => {
    const results = searchStocks(value)
    setStockOptions(
      results.map(stock => ({
        value: stock.code,
        label: `${stock.name} (${stock.code})`,
      }))
    )
  }

  // 选择股票
  const handleStockSelect = (value: string) => {
    const results = searchStocks(value)
    const selected = results.find(s => s.code === value)
    if (selected) {
      setNewStockCode(selected.code)
      setNewStockName(selected.name)
    }
  }

  // 加载自选股列表
  const loadWatchlist = async () => {
    try {
      const data = await screenerApi.getWatchlist()
      setWatchlist(data)
    } catch (error) {
      console.error('加载自选股失败:', error)
    }
  }

  // 从本地存储加载缓存数据
  useEffect(() => {
    try {
      const cached = localStorage.getItem('strategy_results_cache')
      if (cached) {
        setStrategyResults(JSON.parse(cached))
      }
    } catch (e) {
      console.error('加载缓存失败:', e)
    }
  }, [])

  // 保存到本地存储
  useEffect(() => {
    try {
      localStorage.setItem('strategy_results_cache', JSON.stringify(strategyResults))
    } catch (e) {
      console.error('保存缓存失败:', e)
    }
  }, [strategyResults])

  useEffect(() => {
    loadWatchlist()
  }, [])

  // 获取当前策略的缓存结果
  const currentResult = strategyResults[currentStrategy]
  const currentStrategyResult =
    currentResult && Date.now() - currentResult.timestamp < CACHE_EXPIRE_MS
      ? currentResult.data
      : null

  // 检查缓存是否过期
  const isCacheExpired = currentResult ? Date.now() - currentResult.timestamp >= CACHE_EXPIRE_MS : true

  // 运行策略
  const runStrategy = async () => {
    if (watchlist.length === 0) {
      message.warning('请先添加自选股，策略将在您的自选股中筛选信号')
      return
    }

    setLoading(true)
    try {
      const result = await screenerApi.runStrategy(currentStrategy)
      setStrategyResults(prev => ({
        ...prev,
        [currentStrategy]: {
          data: result,
          timestamp: Date.now(),
        },
      }))
      message.success(`策略运行完成，共分析 ${watchlist.length} 只股票`)
    } catch (error) {
      message.error('策略运行失败，请稍后重试')
      console.error('策略运行失败:', error)
    } finally {
      setLoading(false)
    }
  }

  // 打开策略详情弹窗
  const openStrategyDetail = useCallback((strategyId: string) => {
    setSelectedStrategy(strategyId)
    setDetailModalVisible(true)
  }, [])

  // 添加自选股
  const handleAddStock = async () => {
    if (!newStockCode.trim() || !newStockName.trim()) {
      message.warning('请输入股票代码和名称')
      return
    }

    try {
      await screenerApi.addToWatchlist(newStockCode.trim(), newStockName.trim())
      message.success('添加成功')
      setAddModalVisible(false)
      setNewStockCode('')
      setNewStockName('')
      loadWatchlist()
    } catch (error) {
      message.error('添加失败，请稍后重试')
      console.error('添加自选股失败:', error)
    }
  }

  // 移除自选股
  const handleRemoveStock = async (id: number) => {
    try {
      await screenerApi.removeFromWatchlist(id)
      message.success('移除成功')
      loadWatchlist()
    } catch (error) {
      message.error('移除失败，请稍后重试')
      console.error('移除自选股失败:', error)
    }
  }

  // 信号类型标签
  const getSignalTag = (signalType: string) => {
    switch (signalType) {
      case 'BUY':
        return <Tag icon={<ArrowUpOutlined />} color="green">买入</Tag>
      case 'SELL':
        return <Tag icon={<ArrowDownOutlined />} color="red">卖出</Tag>
      default:
        return <Tag icon={<MinusOutlined />} color="default">观望</Tag>
    }
  }

  // 信号类型排序权重：BUY > HOLD/其他 > SELL
  const signalSortWeight = (signalType: string) => {
    if (signalType === 'BUY') return 2
    if (signalType === 'SELL') return 0
    return 1
  }

  // 关键指标排序值（按当前策略提取对应数值字段）
  const indicatorSortValue = (record: StrategyStockResult): number | null => {
    if (currentStrategy === 'momentum') return record.momentum ?? null
    if (currentStrategy === 'mean_reversion') return record.rsi ?? null
    if (currentStrategy === 'low_volatility') return record.volatility ?? null
    return null
  }

  // 策略结果列
  const resultColumns = [
    {
      title: '股票代码',
      dataIndex: 'stock_code',
      key: 'stock_code',
      width: 100,
      sorter: (a: StrategyStockResult, b: StrategyStockResult) =>
        a.stock_code.localeCompare(b.stock_code),
    },
    {
      title: '股票名称',
      dataIndex: 'stock_name',
      key: 'stock_name',
      width: 120,
      sorter: (a: StrategyStockResult, b: StrategyStockResult) =>
        a.stock_name.localeCompare(b.stock_name, 'zh-CN'),
    },
    {
      title: '信号',
      dataIndex: 'signal_type',
      key: 'signal_type',
      width: 80,
      render: (signalType: string) => getSignalTag(signalType),
      sorter: (a: StrategyStockResult, b: StrategyStockResult) =>
        signalSortWeight(a.signal_type) - signalSortWeight(b.signal_type),
    },
    {
      title: '信号强度',
      dataIndex: 'signal_strength',
      key: 'signal_strength',
      width: 150,
      render: (strength: number) => (
        <Progress
          percent={Math.round(strength * 100)}
          size="small"
          status={strength > 0.7 ? 'active' : 'normal'}
          strokeColor={strength > 0.7 ? '#52c41a' : strength > 0.4 ? '#faad14' : '#d9d9d9'}
        />
      ),
      sorter: (a: StrategyStockResult, b: StrategyStockResult) =>
        a.signal_strength - b.signal_strength,
      defaultSortOrder: 'descend' as const,
    },
    {
      title: '建议权重',
      dataIndex: 'weight',
      key: 'weight',
      width: 100,
      render: (weight: number) => weight > 0 ? `${(weight * 100).toFixed(1)}%` : '-',
      sorter: (a: StrategyStockResult, b: StrategyStockResult) => a.weight - b.weight,
    },
    {
      title: '关键指标',
      key: 'indicator',
      width: 150,
      render: (_: unknown, record: StrategyStockResult) => {
        const config = STRATEGY_CONFIG.find(c => c.id === currentStrategy)
        if (config?.id === 'momentum' && record.momentum != null) {
          return `60日动量: ${(record.momentum * 100).toFixed(2)}%`
        }
        if (config?.id === 'mean_reversion' && record.rsi != null) {
          return `RSI: ${record.rsi.toFixed(2)}`
        }
        if (config?.id === 'low_volatility' && record.volatility != null) {
          return `年化波动: ${(record.volatility * 100).toFixed(1)}%`
        }
        return '-'
      },
      sorter: (a: StrategyStockResult, b: StrategyStockResult) => {
        const va = indicatorSortValue(a)
        const vb = indicatorSortValue(b)
        if (va == null && vb == null) return 0
        if (va == null) return -1
        if (vb == null) return 1
        return va - vb
      },
    },
  ]

  // 自选股列
  const watchlistColumns = [
    {
      title: '股票代码',
      dataIndex: 'stock_code',
      key: 'stock_code',
      width: 120,
    },
    {
      title: '股票名称',
      dataIndex: 'stock_name',
      key: 'stock_name',
      width: 150,
    },
    {
      title: '添加理由',
      dataIndex: 'added_reason',
      key: 'added_reason',
      render: (reason: string) => reason || '-',
    },
    {
      title: '添加时间',
      dataIndex: 'added_at',
      key: 'added_at',
      width: 180,
    },
    {
      title: '操作',
      key: 'action',
      width: 100,
      render: (_: unknown, record: Watchlist) => (
        <Popconfirm
          title="确认移除"
          description="确定要从自选股中移除该股票吗？"
          onConfirm={() => handleRemoveStock(record.id)}
          okText="确定"
          cancelText="取消"
        >
          <Button type="text" danger size="small" icon={<DeleteOutlined />}>
            移除
          </Button>
        </Popconfirm>
      ),
    },
  ]

  return (
    <div style={{ padding: '24px' }}>
      <Row gutter={[24, 24]}>
        <Col span={24}>
          <Card
            title={
              <Space>
                <FundProjectionScreenOutlined />
                <span>策略选股</span>
              </Space>
            }
            extra={
              <Space>
                <Button
                  type="primary"
                  icon={<RocketOutlined />}
                  onClick={runStrategy}
                  loading={loading}
                >
                  运行策略
                </Button>
                <Button
                  icon={<PlusOutlined />}
                  onClick={() => {
                    setNewStockCode('')
                    setNewStockName('')
                    setStockOptions([])
                    setAddModalVisible(true)
                  }}
                >
                  添加自选
                </Button>
              </Space>
            }
          >
            <Tabs
              activeKey={currentStrategy}
              onChange={setCurrentStrategy}
              items={STRATEGY_CONFIG.map(strategy => ({
                key: strategy.id,
                label: (
                  <Space>
                    {strategy.id === 'momentum' && <RocketOutlined />}
                    {strategy.id === 'mean_reversion' && <ReloadOutlined />}
                    {strategy.id === 'low_volatility' && <ArrowDownOutlined />}
                    {strategy.name}
                  </Space>
                ),
                children: (
                  <div>
                    <div style={{ marginBottom: 16, padding: 16, background: '#fafafa', borderRadius: 8 }}>
                      <Space direction="vertical" style={{ width: '100%' }} size="small">
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                          <Text type="secondary">{strategy.description}</Text>
                          <Button
                            type="text"
                            icon={<InfoCircleOutlined />}
                            onClick={() => openStrategyDetail(strategy.id)}
                          >
                            算法详情
                          </Button>
                        </div>
                        {currentStrategyResult && isCacheExpired && (
                          <Tag color="orange">
                            <BulbOutlined /> 数据已缓存 {Math.round((Date.now() - currentResult.timestamp) / 60000)} 分钟，建议重新运行获取最新数据
                          </Tag>
                        )}
                      </Space>
                    </div>

                    {currentStrategyResult ? (
                      <>
                        <Table
                          columns={resultColumns}
                          dataSource={currentStrategyResult.selected_stocks.map((item, idx) => ({
                            ...item,
                            key: `${item.stock_code}-${idx}`,
                          }))}
                          pagination={false}
                          rowClassName={(record) => {
                            if (record.signal_type === 'BUY') return 'row-buy'
                            if (record.signal_type === 'SELL') return 'row-sell'
                            return ''
                          }}
                        />
                        <div style={{ marginTop: 16, textAlign: 'right', color: '#999' }}>
                          <Space>
                            <span>执行时间: {currentStrategyResult.execution_time}</span>
                            {currentStrategyResult.latest_data_date && (
                              <span>数据日期: {currentStrategyResult.latest_data_date}</span>
                            )}
                          </Space>
                        </div>
                      </>
                    ) : (
                      <Empty
                        description={
                          <div>
                            <p>点击「运行策略」按钮开始分析您的自选股</p>
                            {watchlist.length === 0 && (
                              <p style={{ color: '#faad14', marginTop: 8 }}>
                                提示：请先添加自选股后再运行策略
                              </p>
                            )}
                          </div>
                        }
                      />
                    )}
                  </div>
                ),
              }))}
            />
          </Card>
        </Col>

        <Col span={24}>
          <Card title="我的自选股">
            <Table
              columns={watchlistColumns}
              dataSource={watchlist.map(item => ({
                ...item,
                key: item.id,
              }))}
              pagination={false}
              locale={{
                emptyText: (
                  <Empty description="暂无自选股，请点击「添加自选」按钮添加股票后开始策略分析" />
                ),
              }}
            />
          </Card>
        </Col>
      </Row>

      {/* 添加自选股弹窗 */}
      <Modal
        title="添加自选股"
        open={addModalVisible}
        onOk={handleAddStock}
        onCancel={() => {
          setAddModalVisible(false)
          setNewStockCode('')
          setNewStockName('')
          setStockOptions([])
        }}
        okText="添加"
        cancelText="取消"
      >
        <div style={{ marginBottom: 16 }}>
          <label style={{ display: 'block', marginBottom: 8 }}>搜索股票</label>
          <AutoComplete
            placeholder="输入股票代码或名称（如：600000 或 茅台）"
            value={newStockName ? `${newStockName} (${newStockCode})` : undefined}
            options={stockOptions}
            onSearch={handleStockSearch}
            onSelect={handleStockSelect}
            style={{ width: '100%' }}
            size="large"
            allowClear
            onClear={() => {
              setNewStockCode('')
              setNewStockName('')
            }}
          />
        </div>
        <div style={{ display: 'flex', gap: 16 }}>
          <div style={{ flex: 1 }}>
            <label style={{ display: 'block', marginBottom: 8 }}>股票代码</label>
            <Input
              placeholder="例如: 600000"
              value={newStockCode}
              onChange={e => setNewStockCode(e.target.value)}
            />
          </div>
          <div style={{ flex: 1 }}>
            <label style={{ display: 'block', marginBottom: 8 }}>股票名称</label>
            <Input
              placeholder="例如: 浦发银行"
              value={newStockName}
              onChange={e => setNewStockName(e.target.value)}
            />
          </div>
        </div>
        <div style={{ marginTop: 12, fontSize: 12, color: '#999' }}>
          💡 提示：在搜索框输入代码或名称，可快速选择股票
        </div>
      </Modal>

      {/* 策略算法详情弹窗 */}
      <Modal
        title={
          <Space>
            {selectedStrategy === 'momentum' && <RocketOutlined />}
            {selectedStrategy === 'mean_reversion' && <ReloadOutlined />}
            {selectedStrategy === 'low_volatility' && <ArrowDownOutlined />}
            <span>{selectedStrategy && STRATEGY_DETAILS[selectedStrategy as keyof typeof STRATEGY_DETAILS]?.name} 算法详情</span>
          </Space>
        }
        open={detailModalVisible}
        onOk={() => setDetailModalVisible(false)}
        onCancel={() => setDetailModalVisible(false)}
        footer={[
          <Button key="ok" type="primary" onClick={() => setDetailModalVisible(false)}>
            我知道了
          </Button>,
        ]}
        width={700}
      >
        {selectedStrategy && (
          <Descriptions column={1} bordered size="small">
            <Descriptions.Item label="策略简介">
              {STRATEGY_DETAILS[selectedStrategy as keyof typeof STRATEGY_DETAILS]?.shortDesc}
            </Descriptions.Item>
            <Descriptions.Item label="核心公式">
              <Text code>{STRATEGY_DETAILS[selectedStrategy as keyof typeof STRATEGY_DETAILS]?.formula}</Text>
            </Descriptions.Item>
            <Descriptions.Item label="信号判定规则">
              <ul style={{ margin: 0, paddingLeft: 16 }}>
                {STRATEGY_DETAILS[selectedStrategy as keyof typeof STRATEGY_DETAILS]?.signalRules.map((rule, idx) => (
                  <li key={idx} style={{ marginBottom: 4 }}>{rule}</li>
                ))}
              </ul>
            </Descriptions.Item>
            <Descriptions.Item label="优点">
              <Space direction="vertical" size={2}>
                {STRATEGY_DETAILS[selectedStrategy as keyof typeof STRATEGY_DETAILS]?.advantages.map((adv, idx) => (
                  <Tag key={idx} color="green" icon={<ArrowUpOutlined />}>{adv}</Tag>
                ))}
              </Space>
            </Descriptions.Item>
            <Descriptions.Item label="缺点">
              <Space direction="vertical" size={2}>
                {STRATEGY_DETAILS[selectedStrategy as keyof typeof STRATEGY_DETAILS]?.disadvantages.map((dis, idx) => (
                  <Tag key={idx} color="red" icon={<ArrowDownOutlined />}>{dis}</Tag>
                ))}
              </Space>
            </Descriptions.Item>
            <Descriptions.Item label="适用场景">
              <Paragraph style={{ margin: 0 }}>
                {STRATEGY_DETAILS[selectedStrategy as keyof typeof STRATEGY_DETAILS]?.suitableScene}
              </Paragraph>
            </Descriptions.Item>
          </Descriptions>
        )}
      </Modal>

      <style>{`
        .row-buy td {
          background-color: #f6ffed !important;
        }
        .row-sell td {
          background-color: #fff2f0 !important;
        }
      `}</style>
    </div>
  )
}

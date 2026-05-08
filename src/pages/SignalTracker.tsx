import { useState, useEffect, useMemo } from 'react'
import { Card, Tabs, Empty, Spin, Calendar, Tooltip, Tag, Space, Modal, Button, Typography, Form, InputNumber, message, Row, Col, Radio, Input } from 'antd'
import { ArrowUpOutlined, ArrowDownOutlined, SettingOutlined, SyncOutlined, UndoOutlined, PlusOutlined, BulbOutlined, CheckCircleOutlined } from '@ant-design/icons'
import { tradeSetApi, type RealtimeAnalysisData, MARKET_ANALYSIS_ALGORITHMS, type MarketAnalysisPendingStatus } from '@/api'
import type { TradeSet, IndicatorStatistics, TradeSetIndicatorSignal, IndicatorHistoryPoint } from '@/types'
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip as RechartsTooltip, ResponsiveContainer, Legend, LineChart, Line, ReferenceLine } from 'recharts'
import { Dayjs } from 'dayjs'

const { Title, Paragraph, Text } = Typography

interface TradeSetWithStats extends TradeSet {
  stats?: IndicatorStatistics[]
  signals?: TradeSetIndicatorSignal[]
  history?: IndicatorHistoryPoint[]
}

interface AlgorithmConfig {
  id: string
  name: string
  description: string
  params: Record<string, number | string>
  paramLabels: Record<string, string>
  calculation: string[]
  usage: string[]
}

const ALGORITHMS: AlgorithmConfig[] = [
  {
    id: 'rsi',
    name: 'RSI 相对强弱指数',
    description: 'RSI（Relative Strength Index）是一种动量指标，用于衡量价格变动的速度和变化幅度。',
    params: {
      period: 14,
      oversold: 30,
      overbought: 70,
    },
    paramLabels: {
      period: '计算周期',
      oversold: '超卖阈值',
      overbought: '超买阈值',
    },
    calculation: [
      '1. 计算每日涨跌幅：Change = 当日收盘价 - 前一日收盘价',
      '2. 分别统计上涨日平均涨幅(AvgGain)和下跌日平均跌幅(AvgLoss)',
      '3. 计算相对强度 RS = AvgGain / AvgLoss',
      '4. RSI = 100 - 100 / (1 + RS)',
      '5. 后续使用平滑公式：RS = (前RS × (周期-1) + 当日涨跌) / 周期',
    ],
    usage: [
      'RSI > 70 表示超买，可能回调',
      'RSI < 30 表示超卖，可能反弹',
      'RSI 从超卖区向上穿越 50 为买入信号',
      'RSI 从超买区向下穿越 50 为卖出信号',
      '顶背离/底背离是强烈的反转信号',
    ],
  },
  {
    id: 'macd',
    name: 'MACD 指数平滑异同移动平均线',
    description: 'MACD 是一种趋势跟踪指标，通过两条移动平均线的差离值来判断买卖时机。',
    params: {
      fast_period: 12,
      slow_period: 26,
      signal_period: 9,
    },
    paramLabels: {
      fast_period: '快速EMA周期',
      slow_period: '慢速EMA周期',
      signal_period: 'DEA信号线周期',
    },
    calculation: [
      '1. 计算 EMA(快速)：指数移动平均（收盘价权重前高后低）',
      '2. 计算 EMA(慢速)：更长周期的指数移动平均',
      '3. DIF = EMA(快速) - EMA(慢速)',
      '4. DEA = DIF 的 N 日指数移动平均（信号线）',
      '5. MACD 柱 = 2 × (DIF - DEA)',
    ],
    usage: [
      'DIF 向上穿 DEA 为金叉，买入信号',
      'DIF 向下穿 DEA 为死叉，卖出信号',
      'MACD 柱由负转正为买入信号',
      'MACD 柱由正转负为卖出信号',
      '顶背离/底背离是强烈的反转信号',
    ],
  },
  {
    id: 'kdj',
    name: 'KDJ 随机指标',
    description: 'KDJ 是一种超买超卖指标，通过最高价、最低价和收盘价的关系来判断趋势。',
    params: {
      n: 9,
      m1: 3,
      m2: 3,
      oversold: 20,
      overbought: 80,
    },
    paramLabels: {
      n: 'RSV计算周期',
      m1: 'K值平滑周期',
      m2: 'D值平滑周期',
      oversold: '超卖阈值',
      overbought: '超买阈值',
    },
    calculation: [
      '1. RSV = (收盘价 - N日最低价) / (N日最高价 - N日最低价) × 100',
      '2. K = RSV 的 M1 日指数移动平均',
      '3. D = K 值的 M2 日指数移动平均',
      '4. J = 3×K - 2×D（K和D的放大差值）',
    ],
    usage: [
      'K 上穿 D 为金叉，买入信号',
      'K 下穿 D 为死叉，卖出信号',
      'J > 100 超买，J < 0 超卖',
      'KD 值在 80 以上为超买区',
      'KD 值在 20 以下为超卖区',
    ],
  },
  {
    id: 'force_index',
    name: '强力指标 (Force Index)',
    description: '出自《以交易为生》，结合价格变动和成交量，衡量多空双方力量的消长。',
    params: {
      short_period: 2,
      long_period: 13,
      extreme_lookback: 40,
      extreme_high_mult: 8,
      extreme_low_mult: 4,
    },
    paramLabels: {
      short_period: '短期EMA周期',
      long_period: '长期EMA周期',
      extreme_lookback: '极端值回溯天数',
      extreme_high_mult: '极端强势倍数',
      extreme_low_mult: '极端弱势倍数',
    },
    calculation: [
      '1. 原始强力指数 = (当日收盘价 - 前一日收盘价) × 当日成交量',
      '2. 短期强力：原始值的 2 日 EMA 平滑（用于精准进出场）',
      '3. 长期强力：原始值的 13 日 EMA 平滑（用于趋势判断）',
    ],
    usage: [
      '强力指数由负转正，空方撤退，买入信号',
      '强力指数由正转负，多头平仓，卖出信号',
      '强力指数远超平均（>8倍），多方狂热，行情或将结束',
      '强力指数远低于平均（>4倍），空方恐慌，下跌或将结束',
      '价格新高但指标未新高：顶背离，平多信号',
      '价格新低但指标未新低：底背离，平空信号',
    ],
  },
]

export default function SignalTracker() {
  const [tradeSets, setTradeSets] = useState<TradeSetWithStats[]>([])
  const [loading, setLoading] = useState(true)
  const [activeTab, setActiveTab] = useState<string>('')
  const [activeChartTab, setActiveChartTab] = useState<string>('rsi')
  const [modalOpen, setModalOpen] = useState(false)
  const [selectedAlgo, setSelectedAlgo] = useState<AlgorithmConfig | null>(null)
  const [manualSignalFormOpen, setManualSignalFormOpen] = useState(false)
  const [selectedDate, setSelectedDate] = useState<string>('')
  const [form] = Form.useForm()
  // 盘口研判状态
  const [analysisLoading, setAnalysisLoading] = useState(false)
  const [realtimeAnalysis, setRealtimeAnalysis] = useState<RealtimeAnalysisData | null>(null)
  const [activeMarketTab, setActiveMarketTab] = useState<string>('volume_ratio')
  const [marketPendingStatus, setMarketPendingStatus] = useState<MarketAnalysisPendingStatus[]>([])
  // 每个算法的人工输入值
  const [algorithmInputValues, setAlgorithmInputValues] = useState<Record<string, string>>({
    chip_peak: '',
    inner_outer_plate: '',
  })
  // 内外盘手动输入
  const [innerPlate, setInnerPlate] = useState<string>('')
  const [outerPlate, setOuterPlate] = useState<string>('')
  // 用户自定义参数（按算法ID分组）
  const [userParams, setUserParams] = useState<Record<string, Record<string, number>>>({
    rsi: { period: 14, oversold: 30, overbought: 70 },
    macd: { fast_period: 12, slow_period: 26, signal_period: 9 },
    kdj: { n: 9, m1: 3, m2: 3, oversold: 20, overbought: 80 },
    force_index: { short_period: 2, long_period: 13, extreme_lookback: 40, extreme_high_mult: 8, extreme_low_mult: 4 },
  })

  const loadData = async () => {
    setLoading(true)
    try {
      const sets = await tradeSetApi.getAllTradeSets()
      setTradeSets(sets || [])

      const signalsPromises = sets.map(set => tradeSetApi.getIndicatorSignals(set.id))
      const historyPromises = sets.map(set => tradeSetApi.getIndicatorHistory(set.id, userParams))
      const [signalsResults, historyResults] = await Promise.all([
        Promise.all(signalsPromises),
        Promise.all(historyPromises),
      ])

      const setsWithStats = sets.map((set, idx) => ({
        ...set,
        signals: signalsResults[idx],
        history: historyResults[idx],
      }))
      setTradeSets(setsWithStats)

      // 默认选中第一个持仓
      if (sets.length > 0 && !activeTab) {
        setActiveTab(sets[0].stock_code)
      }

      // 加载盘口分析未读状态
      const today = new Date().toISOString().split('T')[0]
      const pendingStatus = await tradeSetApi.getMarketAnalysisPendingStatus(today)
      setMarketPendingStatus(pendingStatus)
    } catch (e) {
      console.error('加载数据失败:', e)
    } finally {
      setLoading(false)
    }
  }

  // 加载实时盘口分析数据
  const loadRealtimeAnalysis = async (stockCode: string) => {
    setAnalysisLoading(true)
    try {
      const data = await tradeSetApi.getRealtimeAnalysis(stockCode)
      setRealtimeAnalysis(data)
    } catch (e) {
      console.error('加载实时分析数据失败:', e)
      message.error('加载实时分析数据失败')
    } finally {
      setAnalysisLoading(false)
    }
  }

  // 获取算法的规则说明
  const getAlgorithmRules = (algorithmId: string): { title: string, rules: { range: string, meaning: string, suggestion: string }[] } => {
    switch (algorithmId) {
      case 'volume_ratio':
        return {
          title: '量比规则',
          rules: [
            { range: '< 0.5', meaning: '明显缩量', suggestion: '主力高度控盘，上涨趋势中缩量回调是优质标' },
            { range: '0.5 ~ 1', meaning: '缩量', suggestion: '涨停+量比<1 → 缩量涨停，次日涨停概率大；跌停+量比<1 → 继续下跌概率大' },
            { range: '0.8 ~ 1.2', meaning: '正常成交量', suggestion: '市场相对稳定，观望为主' },
            { range: '1.2 ~ 2.5', meaning: '温和放量', suggestion: '延续当前趋势，温和缓升则涨势健康' },
            { range: '2.5 ~ 5', meaning: '明显放量', suggestion: '突破重要压力位 → 有效突破，可跟进' },
            { range: '5 ~ 10', meaning: '剧烈放量', suggestion: '横盘中 → 上涨空间巨大；上涨末期 → 可能在出货' },
            { range: '> 10', meaning: '极度放量', suggestion: '反转意义强烈，密切关注' },
          ]
        }
      case 'turnover_rate':
        return {
          title: '换手率规则',
          rules: [
            { range: '高位 + 高换手', meaning: '多家博弈', suggestion: '观望为主，避免追高' },
            { range: '低位 + 高换手', meaning: '主力吸筹', suggestion: '看好，可择机进场' },
            { range: '低位 + 低换手', meaning: '不被看好', suggestion: '避免选择，流动性差' },
            { range: '高位 + 低换手', meaning: '涨不动', suggestion: '注意风险，考虑减仓' },
            { range: '< 3%', meaning: '偏低', suggestion: '流动性一般，观望' },
            { range: '3% ~ 10%', meaning: '适中', suggestion: '交投活跃，可正常操作' },
            { range: '> 10%', meaning: '过高', suggestion: '多家博弈，注意风险' },
          ]
        }
      case 'chip_peak':
        return {
          title: '筹码峰规则',
          rules: [
            { range: '上涨时底部坚挺', meaning: '黄金信号', suggestion: '主力锁仓，继续上涨，坚定持有' },
            { range: '上涨中突然松动分散', meaning: '危险信号', suggestion: '主力可能出货，考虑减仓离场' },
            { range: '下跌时下方不变', meaning: '洗盘信号', suggestion: '可以继续持有观察' },
            { range: '单峰坚挺', meaning: '变盘在即', suggestion: '等待方向选择后再操作' },
            { range: '双峰对垒', meaning: '区间振荡', suggestion: '高抛低吸做波段' },
            { range: '多峰林立', meaning: '行情继续', suggestion: '趋势延续，顺势操作' },
            { range: '上峰不移', meaning: '套牢盘多', suggestion: '不要抄底，等待上方筹码消化' },
            { range: '下峰锁定', meaning: '支撑稳固', suggestion: '不离不弃，继续持有' },
          ]
        }
      case 'inner_outer_plate':
        return {
          title: '内外盘规则',
          rules: [
            { range: '外盘 > 内盘 + 价跌', meaning: '主力出货', suggestion: '注意风险，考虑离场' },
            { range: '外盘 > 内盘 + 量价齐升', meaning: '健康上涨', suggestion: '继续看涨，持有' },
            { range: '内盘 > 外盘 + 价不跌反涨', meaning: '主力吸筹', suggestion: '密切关注，可跟进' },
            { range: '内盘 > 外盘 + 放量下跌', meaning: '出货信号', suggestion: '清仓离场' },
            { range: '内外盘都很小', meaning: '主力锁定筹码', suggestion: '不冲高不出局，持有' },
            { range: '外盘是内盘2倍 + 量价齐升', meaning: '强烈看涨', suggestion: '考虑进场加仓' },
            { range: '内外相差无几', meaning: '多空平衡', suggestion: '后市震荡，观望' },
            { range: '大幅拉升+内盘>>外盘+价不跌反涨', meaning: '诱多', suggestion: '谨慎操作，避免追高' },
          ]
        }
      default:
        return { title: '', rules: [] }
    }
  }

  // 计算当前算法的建议信号类型（增强版）
  const getAlgorithmSuggestion = (algorithmId: string): {
    type: 'POSITIVE' | 'NEGATIVE' | 'NEUTRAL',
    description: string,
    value: string,
    level: 'strong' | 'normal' | 'weak'
  } => {
    // 内外盘不需要 realtimeAnalysis
    if (algorithmId === 'inner_outer_plate') {
      const inner = parseFloat(innerPlate) || 0
      const outer = parseFloat(outerPlate) || 0

      if (inner <= 0 && outer <= 0) {
        return { type: 'NEUTRAL', description: '请输入内盘和外盘数值，系统将自动给出建议', value: '请输入', level: 'normal' }
      }

      const total = inner + outer
      const ratio = total > 0 ? (outer / inner).toFixed(2) : '-'
      const value = `内:${inner} 外:${outer} (外/内:${ratio})`

      // 外盘是内盘2倍
      if (outer >= inner * 2) {
        return { type: 'POSITIVE', description: '外盘是内盘2倍，量价齐升，强烈看涨', value, level: 'strong' }
      }
      // 外盘 > 内盘
      if (outer > inner) {
        return { type: 'NEUTRAL', description: '外盘大于内盘，结合股价走势判断：量价齐升看涨，价跌则警惕出货', value, level: 'normal' }
      }
      // 内盘 > 外盘
      if (inner > outer) {
        return { type: 'NEUTRAL', description: '内盘大于外盘，结合股价走势判断：价不跌反涨则主力吸筹，放量下跌则清仓离场', value, level: 'normal' }
      }
      // 内外盘相差无几
      return { type: 'NEUTRAL', description: '内外盘相差无几，多空平衡，后市震荡概率大', value, level: 'normal' }
    }

    // 其他算法需要 realtimeAnalysis
    if (!realtimeAnalysis) {
      return { type: 'NEUTRAL', description: '暂无数据', value: '-', level: 'normal' }
    }

    const { volume_ratio, turnover_rate } = realtimeAnalysis

    switch (algorithmId) {
      case 'volume_ratio': {
        const value = volume_ratio.toFixed(2)
        const vr = volume_ratio
        if (vr >= 10) {
          return { type: 'POSITIVE', description: '极度放量，反转意义强烈，密切关注', value, level: 'strong' }
        } else if (vr >= 5) {
          return { type: 'POSITIVE', description: '剧烈放量，横盘则上涨空间巨大，高位则警惕出货', value, level: 'strong' }
        } else if (vr >= 2.5) {
          return { type: 'POSITIVE', description: '明显放量，若突破压力位则为有效突破', value, level: 'normal' }
        } else if (vr >= 1.2) {
          return { type: 'POSITIVE', description: '温和放量，延续当前趋势，缓升则涨势健康', value, level: 'normal' }
        } else if (vr >= 0.8) {
          return { type: 'NEUTRAL', description: '正常成交量，市场相对稳定', value, level: 'normal' }
        } else if (vr >= 0.5) {
          return { type: 'NEUTRAL', description: '缩量，涨停则次日涨停概率大，跌停则继续下跌概率大', value, level: 'weak' }
        } else {
          return { type: 'NEGATIVE', description: '明显缩量，主力可能高度控盘，观望为主', value, level: 'weak' }
        }
      }
      case 'turnover_rate': {
        const value = `${turnover_rate.toFixed(2)}%`
        const tr = turnover_rate
        if (tr >= 10) {
          return { type: 'NEGATIVE', description: '换手率过高，多家博弈，注意风险，观望为主', value, level: 'strong' }
        } else if (tr >= 3) {
          return { type: 'POSITIVE', description: '换手率适中，交投活跃，可正常操作', value, level: 'normal' }
        } else {
          return { type: 'NEUTRAL', description: '换手率偏低，流动性一般，观望', value, level: 'weak' }
        }
      }
      case 'chip_peak':
        return { type: 'NEUTRAL', description: '请人工判断筹码峰形态（参考下方规则）', value: '-', level: 'normal' }
      default:
        return { type: 'NEUTRAL', description: '无建议', value: '-', level: 'normal' }
    }
  }

  // 检查当前股票当前算法是否已确认
  const isAlgorithmConfirmed = (algorithmId: string): boolean => {
    const currentSet = tradeSets.find(s => s.stock_code === activeTab)
    if (!currentSet) return false
    return marketPendingStatus.some(
      s => s.tradeSetId === currentSet.id && s.algorithmId === algorithmId && s.isConfirmed
    )
  }

  // 保存单个算法的研判
  const saveAlgorithmAnalysis = async (algorithmId: string, signalType: 'POSITIVE' | 'NEGATIVE' | 'NEUTRAL') => {
    const currentSet = tradeSets.find(s => s.stock_code === activeTab)
    if (!currentSet) return

    try {
      const today = new Date().toISOString().split('T')[0]
      const algo = MARKET_ANALYSIS_ALGORITHMS.find(a => a.id === algorithmId)
      const suggestion = getAlgorithmSuggestion(algorithmId)
      const inputValue = algorithmInputValues[algorithmId] || ''

      // 构建信号名和描述
      const signalName = `${algo?.name || algorithmId}-${
        signalType === 'POSITIVE' ? '看多' : signalType === 'NEGATIVE' ? '看空' : '无明显信号'
      }`
      const description = inputValue ? `输入内容: ${inputValue}` : ''
      const indicatorValue = `当前值: ${suggestion.value}`

      await tradeSetApi.createManualSignal(
        currentSet.id,
        today,
        signalType,
        signalName,
        algorithmId,
        indicatorValue,
        description
      )

      message.success(`${algo?.name || algorithmId} 研判已保存`)

      // 清空该算法的输入值
      if (algorithmInputValues[algorithmId]) {
        setAlgorithmInputValues(prev => ({ ...prev, [algorithmId]: '' }))
      }

      // 刷新未读状态
      const newPendingStatus = await tradeSetApi.getMarketAnalysisPendingStatus(today)
      setMarketPendingStatus(newPendingStatus)
      // 刷新信号列表
      loadData()
    } catch (e) {
      console.error('保存研判失败:', e)
      message.error('保存失败')
    }
  }

  // 切换tab时加载实时分析数据
  useEffect(() => {
    if (activeTab) {
      loadRealtimeAnalysis(activeTab)
    }
  }, [activeTab, tradeSets])

  useEffect(() => {
    loadData()
  }, [])

  // 当前选中的股票的信号
  const currentSignals = useMemo(() => {
    if (!activeTab) return []
    const set = tradeSets.find(s => s.stock_code === activeTab)
    return set?.signals || []
  }, [activeTab, tradeSets])

  // 当前选中的股票的指标历史数据
  const currentHistory = useMemo(() => {
    if (!activeTab) return []
    const set = tradeSets.find(s => s.stock_code === activeTab)
    return set?.history || []
  }, [activeTab, tradeSets])

  // 当前股票的柱状图数据
  const barChartData = useMemo(() => {
    const stats: Record<string, { positive: number; negative: number }> = {
      macd: { positive: 0, negative: 0 },
      rsi: { positive: 0, negative: 0 },
      kdj: { positive: 0, negative: 0 },
      force_index: { positive: 0, negative: 0 },
    }

    currentSignals.forEach(signal => {
      const algo = signal.algorithm_id
      if (stats[algo]) {
        if (signal.signal_type === 'POSITIVE') {
          stats[algo].positive++
        } else if (signal.signal_type === 'NEGATIVE') {
          stats[algo].negative++
        }
      }
    })

    const algoNames: Record<string, string> = {
      macd: 'MACD',
      rsi: 'RSI',
      kdj: 'KDJ',
      force_index: '强力指标',
    }

    return Object.entries(stats).map(([key, value]) => ({
      name: algoNames[key] || key.toUpperCase(),
      利好: value.positive,
      利空: value.negative,
    }))
  }, [currentSignals])

  // 日历视图数据
  const calendarData = useMemo(() => {
    const data: Record<string, { positive: number; negative: number; signals: TradeSetIndicatorSignal[] }> = {}

    currentSignals.forEach(signal => {
      if (!data[signal.signal_date]) {
        data[signal.signal_date] = { positive: 0, negative: 0, signals: [] }
      }
      if (signal.signal_type === 'POSITIVE') {
        data[signal.signal_date].positive++
      } else if (signal.signal_type === 'NEGATIVE') {
        data[signal.signal_date].negative++
      }
      data[signal.signal_date].signals.push(signal)
    })

    return data
  }, [currentSignals])

  // 日历单元格渲染
  const dateCellRender = (value: Dayjs) => {
    const dateStr = value.format('YYYY-MM-DD')
    const dayData = calendarData[dateStr]

    // 获取该日期的手动信号
    const dayManualSignals = currentSignals.filter(s => s.signal_date === dateStr && s.algorithm_id === 'MANUAL')

    // 计算颜色
    let bgColor = ''
    let textColor = ''
    let total = 0

    if (dayData) {
      total = dayData.positive + dayData.negative
      if (total > 0) {
        const ratio = (dayData.positive - dayData.negative) / total
        if (ratio > 0.5) {
          bgColor = 'rgba(82, 196, 26, 0.8)'
          textColor = 'white'
        } else if (ratio > 0) {
          bgColor = 'rgba(82, 196, 26, 0.4)'
        } else if (ratio > -0.5) {
          bgColor = 'rgba(245, 34, 45, 0.4)'
        } else {
          bgColor = 'rgba(245, 34, 45, 0.8)'
          textColor = 'white'
        }
      }
    }

    const today = new Date().toISOString().split('T')[0]
    const isToday = dateStr === today

    const signalContent = (
      <div style={{ position: 'relative', width: '100%', height: '100%', minHeight: 60 }}>
        {/* 只给当天显示添加手动信号按钮 */}
        {isToday && (
          <Button
            type="primary"
            ghost
            size="small"
            icon={<PlusOutlined />}
            style={{
              position: 'absolute',
              top: 2,
              right: 2,
              padding: '0 4px',
              fontSize: 12,
              height: 22,
              opacity: 0.3,
              transition: 'opacity 0.2s',
            }}
            className="add-signal-btn"
            onClick={(e) => {
              e.stopPropagation()
              setSelectedDate(dateStr)
              setManualSignalFormOpen(true)
              // 滚动到顶部显示表单
              window.scrollTo({ top: 0, behavior: 'smooth' })
            }}
            onMouseEnter={(e) => {
              (e.currentTarget as HTMLElement).style.opacity = '1'
            }}
            onMouseLeave={(e) => {
              (e.currentTarget as HTMLElement).style.opacity = '0.3'
            }}
          />
        )}

        {/* 手动信号标记 */}
        {dayManualSignals.length > 0 && (
          <div style={{
            position: 'absolute',
            bottom: 2,
            left: 2,
            display: 'flex',
            gap: 2,
            flexWrap: 'wrap',
            maxWidth: 'calc(100% - 4px)',
          }}>
            {dayManualSignals.map(signal => (
              <Tooltip key={signal.id} title={`[手动] ${signal.signal_name}`}>
                <div
                  style={{
                    width: 8,
                    height: 8,
                    borderRadius: '50%',
                    backgroundColor: signal.signal_type === 'POSITIVE' ? '#52c41a' : signal.signal_type === 'NEGATIVE' ? '#f5222d' : '#faad14',
                  }}
                />
              </Tooltip>
            ))}
          </div>
        )}

        {dayData && total > 0 && (
          <div
            style={{
              textAlign: 'center',
              padding: '8px 4px',
              borderRadius: 4,
              backgroundColor: bgColor,
              color: textColor,
              fontWeight: 'bold',
            }}
          >
            <div style={{ fontSize: 12 }}>
              {dayData.positive > 0 && <ArrowUpOutlined style={{ color: '#52c41a' }} />}
              {dayData.positive}
              {'  '}
              {dayData.negative > 0 && <ArrowDownOutlined style={{ color: '#f5222d' }} />}
              {dayData.negative}
            </div>
          </div>
        )}
      </div>
    )

    // 有数据时添加 tooltip
    if (dayData && total > 0) {
      return (
        <Tooltip
          title={
            <div>
              <div style={{ marginBottom: 8, fontWeight: 'bold' }}>{dateStr}</div>
              <div style={{ display: 'flex', gap: 16 }}>
                <span style={{ color: '#52c41a' }}>利好: {dayData.positive}</span>
                <span style={{ color: '#f5222d' }}>利空: {dayData.negative}</span>
              </div>
              <div style={{ marginTop: 8, fontSize: 12 }}>
                {dayData.signals.slice(0, 5).map((s, i) => (
                  <div key={i} style={{ padding: '2px 0' }}>
                    <Tag color={s.signal_type === 'POSITIVE' ? 'green' : s.signal_type === 'NEGATIVE' ? 'red' : 'default'}>
                      {s.algorithm_id.toUpperCase()}
                    </Tag>
                    {s.signal_name}
                  </div>
                ))}
                {dayData.signals.length > 5 && (
                  <div style={{ color: '#999' }}>还有 {dayData.signals.length - 5} 条信号...</div>
                )}
              </div>
            </div>
          }
        >
          {signalContent}
        </Tooltip>
      )
    }

    return signalContent
  }

  if (loading) {
    return (
      <div style={{ textAlign: 'center', padding: 100 }}>
        <Spin size="large" />
      </div>
    )
  }

  if (tradeSets.length === 0) {
    return (
      <div style={{ padding: 100 }}>
        <Empty description="暂无持仓数据" />
      </div>
    )
  }

  const tabItems = tradeSets.map(set => ({
    key: set.stock_code,
    label: set.stock_name,
  }))

  const currentStock = tradeSets.find(s => s.stock_code === activeTab)

  return (
    <div>
      {/* 手动信号表单 - 放在最顶部，和 Calendar 完全隔离 */}
      {manualSignalFormOpen && (
        <Card
          title={`添加手动信号 - ${selectedDate}`}
          style={{ marginBottom: 16 }}
          extra={
            <Button
              onClick={() => {
                setManualSignalFormOpen(false)
                form.resetFields()
              }}
            >
              关闭
            </Button>
          }
        >
          <Form
            form={form}
            layout="vertical"
            onFinish={async (values) => {
              if (!activeTab) {
                message.error('请先选择持仓')
                return
              }

              const currentSet = tradeSets.find(s => s.stock_code === activeTab)
              if (!currentSet) {
                message.error('未找到持仓数据')
                return
              }

              try {
                await tradeSetApi.createManualSignal(
                  currentSet.id,
                  selectedDate,
                  values.signal_type,
                  values.signal_name,
                  values.description
                )
                message.success('手动信号添加成功')
                setManualSignalFormOpen(false)
                form.resetFields()
                loadData()
              } catch (e) {
                console.error('添加手动信号失败:', e)
                message.error('添加手动信号失败')
              }
            }}
          >
            <Row gutter={16}>
              <Col span={6}>
                <Form.Item
                  name="signal_type"
                  label="信号类型"
                  rules={[{ required: true, message: '请选择信号类型' }]}
                  initialValue="POSITIVE"
                >
                  <Radio.Group>
                    <Radio value="POSITIVE" style={{ color: '#52c41a' }}>利好</Radio>
                    <Radio value="NEUTRAL" style={{ color: '#faad14' }}>中性</Radio>
                    <Radio value="NEGATIVE" style={{ color: '#f5222d' }}>利空</Radio>
                  </Radio.Group>
                </Form.Item>
              </Col>
              <Col span={18}>
                <Form.Item
                  name="signal_name"
                  label="信号名称"
                  rules={[{ required: true, message: '请输入信号名称' }]}
                >
                  <Input placeholder="例如：业绩超预期、大股东减持等" />
                </Form.Item>
              </Col>
            </Row>

            <Form.Item
              name="description"
              label="详细说明"
            >
              <Input.TextArea rows={2} placeholder="添加该信号的详细说明（可选）" />
            </Form.Item>

            <Form.Item style={{ marginBottom: 0, textAlign: 'right' }}>
              <Space>
                <Button onClick={() => {
                  setManualSignalFormOpen(false)
                  form.resetFields()
                }}>取消</Button>
                <Button type="primary" htmlType="submit">添加信号</Button>
              </Space>
            </Form.Item>
          </Form>
        </Card>
      )}

      <Card style={{ marginBottom: 16 }}>
        <Tabs
          activeKey={activeTab}
          onChange={setActiveTab}
          items={tabItems}
          style={{ marginBottom: 24 }}
        />

        {currentStock && (
          <div style={{ marginBottom: 24, padding: '0 8px' }}>
            <div style={{ fontSize: 14, color: '#666', marginBottom: 8 }}>
              {currentStock.stock_name} ({currentStock.stock_code})
              {' · '}
              {currentStock.status === 'OPEN' ? '持有中' : '已平仓'}
              {' · '}
              {currentStock.start_date} 至 {currentStock.end_date || '至今'}
            </div>
          </div>
        )}


        {/* 技术指标 Tab 切换 */}
        <Card
          title={
            <Space>
              <span>技术指标</span>
              <Button
                type="text"
                size="small"
                icon={<SettingOutlined />}
                onClick={() => {
                  setSelectedAlgo(ALGORITHMS.find(a => a.id === activeChartTab) || ALGORITHMS[0])
                  setModalOpen(true)
                }}
              >
                算法说明
              </Button>
            </Space>
          }
          size="small"
          style={{ marginBottom: 16 }}
        >
          <Tabs
            activeKey={activeChartTab}
            onChange={setActiveChartTab}
            size="small"
            items={ALGORITHMS.map(algo => ({
              key: algo.id,
              label: algo.name.split(' ')[0],
            }))}
          />

          <div style={{ height: 300, marginTop: 16 }}>
            {activeChartTab === 'rsi' && (
              currentHistory.filter(p => p.rsi).length > 0 ? (
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={currentHistory} margin={{ top: 20, right: 30, left: 20, bottom: 5 }}>
                    <CartesianGrid strokeDasharray="3 3" />
                    <XAxis dataKey="date" tick={{ fontSize: 11 }} />
                    <YAxis domain={[0, 100]} tick={{ fontSize: 11 }} />
                    <RechartsTooltip
                      formatter={(value: any) => value ? [`RSI: ${Number(value).toFixed(2)}`, 'RSI'] : ['-', '']}
                      labelFormatter={(label: any) => `日期: ${label}`}
                    />
                    <ReferenceLine y={70} stroke="#f5222d" strokeDasharray="3 3" label={{ value: '超买', position: 'right', fontSize: 11 }} />
                    <ReferenceLine y={30} stroke="#52c41a" strokeDasharray="3 3" label={{ value: '超卖', position: 'right', fontSize: 11 }} />
                    <Line
                      type="monotone"
                      dataKey="rsi"
                      stroke="#1890ff"
                      strokeWidth={2}
                      dot={false}
                    />
                  </LineChart>
                </ResponsiveContainer>
              ) : (
                <Empty description="暂无 RSI 数据" image={Empty.PRESENTED_IMAGE_SIMPLE} style={{ paddingTop: 80 }} />
              )
            )}

            {activeChartTab === 'macd' && (
              currentHistory.filter(p => p.macd_dif).length > 0 ? (
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={currentHistory} margin={{ top: 20, right: 30, left: 20, bottom: 5 }}>
                    <CartesianGrid strokeDasharray="3 3" />
                    <XAxis dataKey="date" tick={{ fontSize: 11 }} />
                    <YAxis tick={{ fontSize: 11 }} />
                    <RechartsTooltip
                      formatter={(value: any, name: any) => value ? [`${Number(value).toFixed(4)}`, name] : ['-', '']}
                      labelFormatter={(label: any) => `日期: ${label}`}
                    />
                    <ReferenceLine y={0} stroke="#666" strokeDasharray="3 3" />
                    <Line type="monotone" dataKey="macd_dif" name="DIF" stroke="#f5222d" strokeWidth={2} dot={false} />
                    <Line type="monotone" dataKey="macd_dea" name="DEA" stroke="#faad14" strokeWidth={2} dot={false} />
                    <Line type="monotone" dataKey="macd_hist" name="MACD柱" stroke="#1890ff" strokeWidth={1} dot={false} />
                    <Legend />
                  </LineChart>
                </ResponsiveContainer>
              ) : (
                <Empty description="暂无 MACD 数据" image={Empty.PRESENTED_IMAGE_SIMPLE} style={{ paddingTop: 80 }} />
              )
            )}

            {activeChartTab === 'kdj' && (
              currentHistory.filter(p => p.kdj_k).length > 0 ? (
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={currentHistory} margin={{ top: 20, right: 30, left: 20, bottom: 5 }}>
                    <CartesianGrid strokeDasharray="3 3" />
                    <XAxis dataKey="date" tick={{ fontSize: 11 }} />
                    <YAxis domain={[0, 100]} tick={{ fontSize: 11 }} />
                    <RechartsTooltip
                      formatter={(value: any, name: any) => value ? [`${Number(value).toFixed(2)}`, name] : ['-', '']}
                      labelFormatter={(label: any) => `日期: ${label}`}
                    />
                    <ReferenceLine y={80} stroke="#f5222d" strokeDasharray="3 3" label={{ value: '超买', position: 'right', fontSize: 11 }} />
                    <ReferenceLine y={20} stroke="#52c41a" strokeDasharray="3 3" label={{ value: '超卖', position: 'right', fontSize: 11 }} />
                    <Line type="monotone" dataKey="kdj_k" name="K" stroke="#f5222d" strokeWidth={2} dot={false} />
                    <Line type="monotone" dataKey="kdj_d" name="D" stroke="#faad14" strokeWidth={2} dot={false} />
                    <Line type="monotone" dataKey="kdj_j" name="J" stroke="#1890ff" strokeWidth={2} dot={false} />
                    <Legend />
                  </LineChart>
                </ResponsiveContainer>
              ) : (
                <Empty description="暂无 KDJ 数据" image={Empty.PRESENTED_IMAGE_SIMPLE} style={{ paddingTop: 80 }} />
              )
            )}

            {activeChartTab === 'force_index' && (
              currentHistory.filter(p => p.force_ema2).length > 0 ? (
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={currentHistory} margin={{ top: 20, right: 30, left: 20, bottom: 5 }}>
                    <CartesianGrid strokeDasharray="3 3" />
                    <XAxis dataKey="date" tick={{ fontSize: 11 }} />
                    <YAxis tick={{ fontSize: 11 }} />
                    <RechartsTooltip
                      formatter={(value: any, name: any) => value ? [`${Number(value).toFixed(0)}`, name] : ['-', '']}
                      labelFormatter={(label: any) => `日期: ${label}`}
                    />
                    <ReferenceLine y={0} stroke="#666" strokeDasharray="3 3" />
                    <Line type="monotone" dataKey="force_ema2" name="短期强力(2日EMA)" stroke="#f5222d" strokeWidth={2} dot={false} />
                    <Line type="monotone" dataKey="force_ema13" name="长期强力(13日EMA)" stroke="#1890ff" strokeWidth={2} dot={false} />
                    <Legend />
                  </LineChart>
                </ResponsiveContainer>
              ) : (
                <Empty description="暂无强力指标数据" image={Empty.PRESENTED_IMAGE_SIMPLE} style={{ paddingTop: 80 }} />
              )
            )}
          </div>
        </Card>

        {/* 盘口研判卡片 */}
        <Card
          title={
            <Space>
              <span>📊 盘口研判</span>
              <Button
                type="text"
                size="small"
                icon={<SyncOutlined spin={analysisLoading} />}
                onClick={() => activeTab && loadRealtimeAnalysis(activeTab)}
                disabled={analysisLoading || !activeTab}
              >
                刷新
              </Button>
            </Space>
          }
          size="small"
          style={{ marginBottom: 16 }}
        >
          {analysisLoading ? (
            <div style={{ textAlign: 'center', padding: '30px 0' }}>
              <Spin />
            </div>
          ) : realtimeAnalysis ? (
            <div>
              {/* 实时数据展示 */}
              <Row gutter={16} style={{ marginBottom: 20 }}>
                <Col span={6}>
                  <div style={{ fontSize: 12, color: '#999', marginBottom: 4 }}>当前价</div>
                  <div style={{ fontSize: 20, fontWeight: 600 }}>¥{realtimeAnalysis.current_price.toFixed(2)}</div>
                </Col>
                <Col span={6}>
                  <div style={{ fontSize: 12, color: '#999', marginBottom: 4 }}>涨跌幅</div>
                  <div style={{ fontSize: 20, fontWeight: 600, color: realtimeAnalysis.change_percent >= 0 ? '#52c41a' : '#f5222d' }}>
                    {realtimeAnalysis.change_percent >= 0 ? '+' : ''}{realtimeAnalysis.change_percent.toFixed(2)}%
                  </div>
                </Col>
                <Col span={6}>
                  <div style={{ fontSize: 12, color: '#999', marginBottom: 4 }}>量比</div>
                  <div style={{ fontSize: 20, fontWeight: 600, color: realtimeAnalysis.volume_ratio >= 2 ? '#f5222d' : realtimeAnalysis.volume_ratio >= 1 ? '#52c41a' : '#faad14' }}>
                    {realtimeAnalysis.volume_ratio.toFixed(2)}
                  </div>
                </Col>
                <Col span={6}>
                  <div style={{ fontSize: 12, color: '#999', marginBottom: 4 }}>换手率</div>
                  <div style={{ fontSize: 20, fontWeight: 600, color: realtimeAnalysis.turnover_rate >= 10 ? '#f5222d' : realtimeAnalysis.turnover_rate >= 3 ? '#52c41a' : '#faad14' }}>
                    {realtimeAnalysis.turnover_rate.toFixed(2)}%
                  </div>
                </Col>
              </Row>

              {/* 算法 Tab 切换 */}
              <Tabs
                activeKey={activeMarketTab}
                onChange={setActiveMarketTab}
                size="small"
                items={MARKET_ANALYSIS_ALGORITHMS.map(algo => ({
                  key: algo.id,
                  label: (
                    <Space>
                      {isAlgorithmConfirmed(algo.id) ? (
                        <CheckCircleOutlined style={{ color: '#52c41a', fontSize: 14 }} />
                      ) : (
                        <span style={{ width: 10, height: 10, borderRadius: '50%', background: '#f5222d', display: 'inline-block' }} />
                      )}
                      {algo.name}
                    </Space>
                  ),
                }))}
              />

              {/* 当前算法内容 */}
              <div style={{ marginTop: 16 }}>
                {(() => {
                  const algo = MARKET_ANALYSIS_ALGORITHMS.find(a => a.id === activeMarketTab)
                  const suggestion = getAlgorithmSuggestion(activeMarketTab)
                  const rules = getAlgorithmRules(activeMarketTab)
                  const isConfirmed = isAlgorithmConfirmed(activeMarketTab)

                  return (
                    <div>
                      {/* 参考提示卡片 */}
                      <div style={{
                        marginBottom: 20,
                        padding: '16px',
                        borderRadius: 8,
                        background: suggestion.type === 'POSITIVE' ? '#f6ffed' :
                                    suggestion.type === 'NEGATIVE' ? '#fff2f0' : '#fffbe6',
                        border: `1px solid ${suggestion.type === 'POSITIVE' ? '#b7eb8f' :
                                            suggestion.type === 'NEGATIVE' ? '#ffccc7' : '#ffe58f'}`,
                      }}>
                        <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between' }}>
                          <div style={{ flex: 1 }}>
                            <div style={{ display: 'flex', alignItems: 'center', marginBottom: 8 }}>
                              <BulbOutlined style={{
                                fontSize: 20,
                                marginRight: 8,
                                color: suggestion.type === 'POSITIVE' ? '#52c41a' :
                                       suggestion.type === 'NEGATIVE' ? '#f5222d' : '#faad14',
                              }} />
                              <span style={{
                                fontWeight: 600,
                                fontSize: 14,
                                color: suggestion.type === 'POSITIVE' ? '#52c41a' :
                                       suggestion.type === 'NEGATIVE' ? '#f5222d' : '#faad14',
                              }}>
                                {suggestion.type === 'POSITIVE' ? '🟢 看多信号' :
                                 suggestion.type === 'NEGATIVE' ? '🔴 看空信号' : '🟡 中性信号'}
                                {suggestion.level === 'strong' ? ' - 强烈' : suggestion.level === 'weak' ? ' - 较弱' : ''}
                              </span>
                            </div>
                            <div style={{ color: '#666', fontSize: 13, lineHeight: 1.6 }}>
                              {suggestion.description}
                            </div>
                          </div>
                          {/* 量比/换手率：右侧显示数值 */}
                          {activeMarketTab !== 'inner_outer_plate' && activeMarketTab !== 'chip_peak' && (
                            <div style={{ textAlign: 'right', marginLeft: 16, minWidth: 80 }}>
                              <div style={{
                                fontSize: 24,
                                fontWeight: 700,
                                color: suggestion.type === 'POSITIVE' ? '#52c41a' :
                                       suggestion.type === 'NEGATIVE' ? '#f5222d' : '#faad14',
                              }}>
                                {suggestion.value}
                              </div>
                              <div style={{ fontSize: 10, color: '#999' }}>
                                {algo?.name}
                              </div>
                            </div>
                          )}
                        </div>
                      </div>

                      {/* 内外盘：显示输入框 */}
                      {activeMarketTab === 'inner_outer_plate' && (
                        <div style={{ marginBottom: 20, padding: '20px', background: '#fafafa', borderRadius: 8 }}>
                          <Row gutter={16}>
                            <Col span={12}>
                              <div style={{ fontSize: 12, color: '#999', marginBottom: 4, textAlign: 'left' }}>
                                📥 内盘（主动卖出）
                              </div>
                              <Input
                                type="number"
                                placeholder="输入内盘数值"
                                value={innerPlate}
                                onChange={(e) => setInnerPlate(e.target.value)}
                                style={{ textAlign: 'center', fontSize: 16, fontWeight: 600 }}
                              />
                            </Col>
                            <Col span={12}>
                              <div style={{ fontSize: 12, color: '#999', marginBottom: 4, textAlign: 'left' }}>
                                📤 外盘（主动买入）
                              </div>
                              <Input
                                type="number"
                                placeholder="输入外盘数值"
                                value={outerPlate}
                                onChange={(e) => setOuterPlate(e.target.value)}
                                style={{ textAlign: 'center', fontSize: 16, fontWeight: 600 }}
                              />
                            </Col>
                          </Row>
                        </div>
                      )}

                      {/* 规则速查表 */}
                      <Card size="small" title={`📋 ${rules.title}速查表`} style={{ marginBottom: 20 }}>
                        <div style={{ maxHeight: 300, overflowY: 'auto' }}>
                          {rules.rules.map((rule, idx) => (
                            <div
                              key={idx}
                              style={{
                                display: 'flex',
                                padding: '10px 0',
                                borderBottom: idx < rules.rules.length - 1 ? '1px solid #f0f0f0' : 'none',
                                fontSize: 12,
                              }}
                            >
                              <div style={{
                                minWidth: 100,
                                fontWeight: 600,
                                color: '#1890ff',
                                marginRight: 12,
                              }}>
                                {rule.range}
                              </div>
                              <div style={{ flex: 1 }}>
                                <div style={{ fontWeight: 500, marginBottom: 2, color: '#333' }}>{rule.meaning}</div>
                                <div style={{ color: '#666' }}>{rule.suggestion}</div>
                              </div>
                            </div>
                          ))}
                        </div>
                      </Card>

                      {/* 人工输入备注 */}
                      {(activeMarketTab === 'chip_peak' || activeMarketTab === 'inner_outer_plate') && (
                        <div style={{ marginBottom: 20 }}>
                          <div style={{ fontSize: 12, color: '#999', marginBottom: 8 }}>
                            💡 观察笔记（可选）
                          </div>
                          <Input
                            placeholder={activeMarketTab === 'chip_peak'
                              ? '如: 底部单峰密集，上峰已消化，下峰锁定，主力筹码集中'
                              : '如: 外盘大于内盘但价格不涨，警惕主力出货'
                            }
                            value={algorithmInputValues[activeMarketTab] || ''}
                            onChange={(e) => setAlgorithmInputValues(prev => ({ ...prev, [activeMarketTab]: e.target.value }))}
                          />
                        </div>
                      )}

                      {/* 已确认提示 */}
                      {isConfirmed ? (
                        <div style={{ textAlign: 'center', padding: '24px', background: '#f6ffed', borderRadius: 8, border: '1px solid #b7eb8f' }}>
                          <CheckCircleOutlined style={{ fontSize: 32, marginBottom: 8, color: '#52c41a' }} />
                          <div style={{ fontSize: 14, fontWeight: 600, color: '#52c41a' }}>今日已确认</div>
                        </div>
                      ) : (
                        /* 保存按钮 */
                        <div style={{ textAlign: 'center', padding: '16px 0' }}>
                          <div style={{ fontSize: 12, color: '#999', marginBottom: 12 }}>
                            根据观察和规则，给出你的判断：
                          </div>
                          <Space size="middle">
                            <Button
                              type="primary"
                              size="large"
                              icon={<ArrowUpOutlined />}
                              onClick={() => saveAlgorithmAnalysis(activeMarketTab, 'POSITIVE')}
                              style={{ background: '#52c41a', borderColor: '#52c41a' }}
                            >
                              🟢 看多
                            </Button>
                            <Button
                              size="large"
                              onClick={() => saveAlgorithmAnalysis(activeMarketTab, 'NEUTRAL')}
                            >
                              🟡 无明显信号
                            </Button>
                            <Button
                              type="primary"
                              danger
                              size="large"
                              icon={<ArrowDownOutlined />}
                              onClick={() => saveAlgorithmAnalysis(activeMarketTab, 'NEGATIVE')}
                            >
                              🔴 看空
                            </Button>
                          </Space>
                        </div>
                      )}
                    </div>
                  )
                })()}
              </div>
            </div>
          ) : (
            <div style={{ textAlign: 'center', padding: '30px 0', color: '#999' }}>
              请先选择持仓股票
            </div>
          )}
        </Card>

        {/* 柱状图 */}
        <Card title="信号统计" size="small">
          <div style={{ height: 250 }}>
            {barChartData.some(d => d.利好 > 0 || d.利空 > 0) ? (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={barChartData} margin={{ top: 20, right: 30, left: 20, bottom: 5 }}>
                  <CartesianGrid strokeDasharray="3 3" />
                  <XAxis dataKey="name" />
                  <YAxis />
                  <RechartsTooltip />
                  <Legend />
                  <Bar dataKey="利好" fill="#52c41a" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="利空" fill="#f5222d" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            ) : (
              <Empty description="暂无信号数据" image={Empty.PRESENTED_IMAGE_SIMPLE} style={{ paddingTop: 60 }} />
            )}
          </div>
        </Card>

      </Card>

      {/* 日历视图 */}
      <Card title="信号日历">
        <Calendar cellRender={dateCellRender} />
        <div style={{ marginTop: 16, textAlign: 'center' }}>
          <Space size="middle">
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <div style={{ width: 16, height: 16, backgroundColor: 'rgba(82, 196, 26, 0.8)', borderRadius: 2 }}></div>
              <span>利好主导</span>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <div style={{ width: 16, height: 16, backgroundColor: 'rgba(82, 196, 26, 0.4)', borderRadius: 2 }}></div>
              <span>偏利好</span>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <div style={{ width: 16, height: 16, backgroundColor: 'rgba(245, 34, 45, 0.4)', borderRadius: 2 }}></div>
              <span>偏利空</span>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <div style={{ width: 16, height: 16, backgroundColor: 'rgba(245, 34, 45, 0.8)', borderRadius: 2 }}></div>
              <span>利空主导</span>
            </div>
          </Space>
        </div>
      </Card>

      {/* 算法说明弹窗 */}
      <Modal
        title={selectedAlgo?.name}
        open={modalOpen}
        onCancel={() => setModalOpen(false)}
        footer={null}
        width={600}
      >
        {selectedAlgo && (
          <Form
            layout="vertical"
            initialValues={userParams[selectedAlgo.id]}
            onFinish={async (values) => {
              // 保存参数
              setUserParams(prev => ({
                ...prev,
                [selectedAlgo.id]: values,
              }))

              // 如果有选中的持仓，重新计算该持仓的历史数据
              if (activeTab && tradeSets.length > 0) {
                const currentSet = tradeSets.find(s => s.stock_code === activeTab)
                if (currentSet) {
                  try {
                    const newHistory = await tradeSetApi.getIndicatorHistory(currentSet.id, {
                      ...userParams,
                      [selectedAlgo.id]: values,
                    })
                    setTradeSets(prev => prev.map(s =>
                      s.stock_code === activeTab ? { ...s, history: newHistory } : s
                    ))
                    message.success('参数已应用，曲线已更新')
                  } catch (e) {
                    console.error('更新曲线失败:', e)
                    message.error('更新曲线失败')
                  }
                }
              }
            }}
          >
            <Paragraph style={{ fontSize: 14, color: '#666', marginBottom: 16 }}>
              {selectedAlgo.description}
            </Paragraph>

            <Title level={5} style={{ marginBottom: 12 }}>计算逻辑</Title>
            <Card size="small" style={{ marginBottom: 20 }}>
              <div style={{ padding: '4px 0' }}>
                {selectedAlgo.calculation.map((item, index) => (
                  <div key={index} style={{ padding: '4px 0', display: 'flex', alignItems: 'flex-start' }}>
                    <Text style={{ color: '#666', marginRight: 8, fontSize: 12 }}>{index + 1}.</Text>
                    <Text style={{ fontSize: 13 }}>{item}</Text>
                  </div>
                ))}
              </div>
            </Card>

            <Title level={5} style={{ marginBottom: 12 }}>参数设置</Title>
            <Card size="small" style={{ marginBottom: 20 }}>
              <Row gutter={16}>
                {Object.entries(selectedAlgo.params).map(([key]) => (
                  <Col span={12} key={key}>
                    <Form.Item
                      name={key}
                      label={selectedAlgo.paramLabels[key]}
                      rules={[{ required: true, message: '请输入参数' }]}
                    >
                      <InputNumber min={1} style={{ width: '100%' }} />
                    </Form.Item>
                  </Col>
                ))}
              </Row>
              <Space>
                <Button type="primary" htmlType="submit" icon={<SyncOutlined />}>
                  应用参数
                </Button>
                <Button
                  icon={<UndoOutlined />}
                  onClick={() => {
                    // 重置为默认值
                    setUserParams(prev => ({
                      ...prev,
                      [selectedAlgo.id]: selectedAlgo.params as Record<string, number>,
                    }))
                    // 重新设置表单值
                    message.info('已重置为默认参数')
                  }}
                >
                  重置默认
                </Button>
              </Space>
            </Card>

            <Title level={5} style={{ marginBottom: 12 }}>使用方法</Title>
            <Card size="small">
              <div style={{ padding: '4px 0' }}>
                {selectedAlgo.usage.map((item, index) => (
                  <div key={index} style={{ padding: '4px 0', display: 'flex', alignItems: 'flex-start' }}>
                    <Text style={{ color: '#1890ff', marginRight: 8 }}>•</Text>
                    <Text style={{ fontSize: 13 }}>{item}</Text>
                  </div>
                ))}
              </div>
            </Card>
          </Form>
        )}
      </Modal>
    </div>
  )
}

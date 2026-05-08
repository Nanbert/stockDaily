import { callApi } from './client'
import type { TradeSet, TradeSetOperation, TradeSetPnl, BatchPnlResult, IndicatorStatistics, TradeSetIndicatorSignal, IndicatorHistoryPoint } from '../types'

export const tradeSetApi = {
  /** 获取所有完整交易 */
  getAllTradeSets: (status?: string): Promise<TradeSet[]> =>
    callApi('get_all_trade_sets', { status }),

  /** 获取单个完整交易详情 */
  getTradeSetById: (id: number): Promise<[TradeSet, TradeSetOperation[]]> =>
    callApi('get_trade_set_by_id', { id }),

  /** 获取股票的进行中交易 */
  getOpenTradeSetByStock: (stock_code: string): Promise<TradeSet | null> =>
    callApi('get_open_trade_set_by_stock', { stock_code }),

  /** 计算交易集的实时盈亏 */
  calculatePnl: (id: number): Promise<TradeSetPnl> =>
    callApi('calculate_trade_set_pnl', { id }),

  /** 批量计算多个交易集的实时盈亏 */
  batchCalculatePnl: (ids: number[]): Promise<BatchPnlResult[]> =>
    callApi('batch_calculate_trade_set_pnl', { ids }),

  /** 计算交易集的所有技术指标信号（支持自定义参数） */
  calculateIndicators: (id: number, params?: Record<string, Record<string, number>>): Promise<IndicatorStatistics[]> =>
    callApi('calculate_trade_set_indicators', { id, params }),

  /** 获取交易集的技术指标统计结果 */
  getIndicators: (id: number): Promise<IndicatorStatistics[]> =>
    callApi('get_trade_set_indicators', { id }),

  /** 获取交易集的所有技术指标信号历史 */
  getIndicatorSignals: (id: number): Promise<TradeSetIndicatorSignal[]> =>
    callApi('get_trade_set_indicator_signals', { id }),

  /** 获取交易集的完整技术指标历史数据（用于画图，支持自定义参数） */
  getIndicatorHistory: (id: number, params?: Record<string, Record<string, number>>): Promise<IndicatorHistoryPoint[]> =>
    callApi('get_trade_set_indicator_history', { id, params }),

  /** 创建手动信号 */
  createManualSignal: (
    tradeSetId: number,
    signalDate: string,
    signalType: 'POSITIVE' | 'NEGATIVE' | 'NEUTRAL',
    signalName: string,
    signalTag?: string,
    indicatorValue?: string,
    description?: string
  ): Promise<number> =>
    callApi('create_manual_signal', {
      tradeSetId,
      signalDate,
      signalType,
      signalName,
      signalTag,
      indicatorValue,
      description,
    }),

  /** 更新手动信号 */
  updateManualSignal: (
    id: number,
    signalType?: 'POSITIVE' | 'NEGATIVE' | 'NEUTRAL' | null,
    signalName?: string | null,
    description?: string | null
  ): Promise<void> =>
    callApi('update_manual_signal', {
      id,
      signalType,
      signalName,
      description,
    }),

  /** 删除手动信号 */
  deleteManualSignal: (id: number): Promise<void> =>
    callApi('delete_manual_signal', { id }),

  /** 获取实时盘口分析数据（量比、换手率等） */
  getRealtimeAnalysis: (stockCode: string): Promise<RealtimeAnalysisData> =>
    callApi('get_realtime_analysis', { stockCode }),

  /** 保存人工研判信号 */
  saveManualAnalysis: (
    tradeSetId: number,
    signalDate: string,
    signalType: 'POSITIVE' | 'NEGATIVE' | 'NEUTRAL',
    innerOuterPlate?: string,
    chipPeak?: string,
  ): Promise<number> =>
    callApi('save_manual_analysis', {
      tradeSetId,
      signalDate,
      signalType,
      innerOuterPlate,
      chipPeak,
    }),

  /** 获取今日未进行人工研判的持仓数量（旧接口，保留兼容） */
  getPendingAnalysisCount: (today: string): Promise<number> =>
    callApi('get_pending_analysis_count', { today }),

  /** 获取盘口分析未读状态 */
  getMarketAnalysisPendingStatus: (today: string): Promise<MarketAnalysisPendingStatus[]> =>
    callApi('get_market_analysis_pending_status', { today }),

  /** 获取持仓仪表板统计数据 */
  getPositionDashboardStats: (tradeSetId: number): Promise<PositionDashboardStats> =>
    callApi('get_position_dashboard_stats', { tradeSetId }),
}

/** 实时盘口分析数据 */
export interface RealtimeAnalysisData {
  stock_code: string
  stock_name: string
  current_price: number
  change_percent: number
  volume_ratio: number
  turnover_rate: number
  volume: number
}

/** 盘口分析未读状态 */
export interface MarketAnalysisPendingStatus {
  tradeSetId: number
  algorithmId: string
  isConfirmed: boolean
}

/** 4个盘口分析算法ID */
export const MARKET_ANALYSIS_ALGORITHMS = [
  { id: 'volume_ratio', name: '量比', description: '成交量比率分析' },
  { id: 'turnover_rate', name: '换手率', description: '换手率分析' },
  { id: 'chip_peak', name: '筹码峰', description: '筹码峰形态分析，人工输入' },
  { id: 'inner_outer_plate', name: '内外盘', description: '内外盘对比分析，人工输入' },
] as const

/** 持仓仪表板统计数据 */
export interface PositionDashboardStats {
  stockCode: string
  stockName: string
  holdDays: number
  upDays: number
  downDays: number
  flatDays: number
  maxConsecutiveUpDays: number
  maxConsecutiveDownDays: number
  maxProfitRate: number
  maxLossRate: number
  highestPrice: number
  highestPriceDate: string
  lowestPrice: number
  lowestPriceDate: string
  daysFromHigh: number
  daysFromLow: number
  currentPrice: number
  avgCost: number
  currentProfitRate: number
}

// 注意：请使用 tradeSetApi.getPositionDashboardStats 替代独立函数

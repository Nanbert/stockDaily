import { callApi } from './client'

export interface PriceBar {
  date: string
  high: number
  low: number
  close: number
}

export interface StopLossResult {
  date: string
  current_low: number
  prev_low: number
  penetration_points: number
  penetration_flag: number
  sum_penetration_10d: number
  count_penetration_10d: number
  avg_penetration: number
  raw_stop_loss: number
  final_stop_loss: number
}

export interface StopLossAnalysis {
  total_periods: number
  stop_loss_hits: number
  false_signals: number
  false_signal_rate: number
}

export interface AlgorithmParams {
  lookback_period: number
  multiplier: number
  keep_days: number
}

export interface AlgorithmInfo {
  id: string
  name: string
  description: string
  source: string
  default_params: AlgorithmParams
}

export interface PositionStopLossAdvice {
  stock_code: string
  stock_name: string
  current_price: number
  stop_loss_price: number
  stop_loss_distance_pct: number
  is_triggered: boolean
  algorithm: string
}

export interface StopLossHistory {
  id: number
  stock_code: string
  algorithm_id: string
  algorithm_name?: string
  calc_date: string
  current_price: number
  stop_loss_price: number
  is_triggered: boolean
  created_at: string
}

export const stopLossApi = {
  /**
   * 获取所有可用的止损算法
   */
  getStopLossAlgorithms: async (): Promise<AlgorithmInfo[]> => {
    return callApi('get_stop_loss_algorithms')
  },

  /**
   * 获取所有持仓的止损建议
   */
  getAllPositionStopLoss: async (params?: {
    algorithm?: string
    lookbackDays?: number
    multiplier?: number
    keepDays?: number
  }): Promise<PositionStopLossAdvice[]> => {
    return callApi('get_all_position_stop_loss', params || {})
  },

  /**
   * 计算单只股票的算法止损历史系列（用于图表展示）
   */
  calculateStopLossSeries: async (params: {
    stock_code: string
    algorithm_id: string
    lookback_period?: number
    multiplier?: number
    keep_days?: number
    days?: number
  }): Promise<StopLossResult[]> => {
    return callApi('calculate_stop_loss_series', params)
  },

  /**
   * 获取止损历史记录
   */
  getStopLossHistory: async (stock_code: string, limit?: number): Promise<StopLossHistory[]> => {
    return callApi('get_stop_loss_history', { stock_code, limit })
  },

  /**
   * 获取最新止损价（所有算法）
   */
  getLatestStopLoss: async (stock_code: string): Promise<StopLossHistory[]> => {
    return callApi('get_latest_stop_loss', { stock_code })
  },

  /**
   * 刷新所有持仓股票的止损历史数据
   * 返回: (处理的股票数, 保存的记录数)
   */
  refreshAllStopLossData: async (): Promise<[number, number]> => {
    return callApi('refresh_all_stop_loss_data')
  },
}

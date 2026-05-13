import { callApi } from './client'

export interface PriceBar {
  date: string
  high: number
  low: number
  close: number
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
}

import { callApi } from './client'
import type { StockSignal, RiskAlert } from '../types'

export const signalApi = {
  /**
   * 获取股票信号列表
   */
  getSignals: (params?: {
    stock_code?: string
    start_date?: string
    end_date?: string
    page?: number
    page_size?: number
  }): Promise<StockSignal[]> =>
    callApi('get_signals', params),

  /**
   * 创建股票信号
   */
  createSignal: (signal: Omit<StockSignal, 'id' | 'created_at'>): Promise<StockSignal> =>
    callApi('create_signal', { dto: signal }),

  /**
   * 删除股票信号
   */
  deleteSignal: (id: number): Promise<void> =>
    callApi('delete_signal', { id }),

  /**
   * 计算风险评分
   */
  calculateRiskScore: (stock_code: string): Promise<number> =>
    callApi('calculate_risk_score', { stock_code }),

  /**
   * 获取风险预警列表
   */
  getRiskAlerts: (params?: {
    start_date?: string
    end_date?: string
    is_acknowledged?: boolean
  }): Promise<RiskAlert[]> =>
    callApi('get_risk_alerts', params),

  /**
   * 确认风险预警
   */
  acknowledgeAlert: (id: number): Promise<RiskAlert> =>
    callApi('acknowledge_alert', { id }),
}

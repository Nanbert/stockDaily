import { callApi } from './client'
import type { BasicStats, MonthlyPnl, EquityPoint } from '../types'

export const statsApi = {
  /**
   * 获取基础统计
   */
  getBasicStats: (): Promise<BasicStats> =>
    callApi('get_basic_stats'),

  /**
   * 获取月度盈亏
   */
  getMonthlyPnl: (): Promise<MonthlyPnl[]> =>
    callApi('get_monthly_pnl'),

  /**
   * 获取权益曲线
   */
  getEquityCurve: (): Promise<EquityPoint[]> =>
    callApi('get_equity_curve'),
}

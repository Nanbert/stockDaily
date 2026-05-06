import { createApi } from './factory'
import type { BasicStats, MonthlyPnl, EquityPoint } from '../types'

interface StatsApi {
  /** 获取基础统计 */
  getBasicStats: () => Promise<BasicStats>
  /** 获取月度盈亏 */
  getMonthlyPnl: () => Promise<MonthlyPnl[]>
  /** 获取权益曲线 */
  getEquityCurve: () => Promise<EquityPoint[]>
}

export const statsApi = createApi<StatsApi>({
  getBasicStats: { command: 'get_basic_stats', mode: 'none' },
  getMonthlyPnl: { command: 'get_monthly_pnl', mode: 'none' },
  getEquityCurve: { command: 'get_equity_curve', mode: 'none' },
})

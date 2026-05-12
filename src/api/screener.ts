import { callApi } from './client'
import type {
  Watchlist,
  StrategyResult,
  StrategySignal,
} from '../types'

export const screenerApi = {
  /** 获取自选股列表 */
  getWatchlist: (): Promise<Watchlist[]> =>
    callApi('get_watchlist'),

  /** 添加股票到自选 */
  addToWatchlist: (stockCode: string, stockName: string, addedReason?: string): Promise<Watchlist> =>
    callApi('add_to_watchlist', { stockCode, stockName, addedReason }),

  /** 从自选股移除 */
  removeFromWatchlist: (id: number): Promise<void> =>
    callApi('remove_from_watchlist', { id }),

  /** 运行策略 */
  runStrategy: (strategyName: string): Promise<StrategyResult> =>
    callApi('run_strategy', { strategyName }),

  /** 获取策略信号历史 */
  getStrategySignals: (limit?: number): Promise<StrategySignal[]> =>
    callApi('get_strategy_signals', { limit }),

  /** 标记信号为已读 */
  markSignalViewed: (id: number): Promise<void> =>
    callApi('mark_signal_viewed', { id }),
}

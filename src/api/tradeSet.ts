import { callApi } from './client'
import type { TradeSet, TradeSetOperation, TradeSetPnl, BatchPnlResult } from '../types'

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
}

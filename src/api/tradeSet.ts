import { createApi } from './factory'
import type { TradeSet, TradeSetOperation, TradeSetPnl, BatchPnlResult } from '../types'

interface TradeSetApi {
  /** 获取所有完整交易 */
  getAllTradeSets: (status?: string) => Promise<TradeSet[]>
  /** 获取单个完整交易详情 */
  getTradeSetById: (id: number) => Promise<[TradeSet, TradeSetOperation[]]>
  /** 获取股票的进行中交易 */
  getOpenTradeSetByStock: (stock_code: string) => Promise<TradeSet | null>
  /** 计算交易集的实时盈亏 */
  calculatePnl: (id: number) => Promise<TradeSetPnl>
  /** 批量计算多个交易集的实时盈亏 */
  batchCalculatePnl: (ids: number[]) => Promise<BatchPnlResult[]>
}

export const tradeSetApi = createApi<TradeSetApi>({
  getAllTradeSets: 'get_all_trade_sets',
  getTradeSetById: {
    command: 'get_trade_set_by_id',
    mode: 'multi',
    transform: (id: number) => ({ id }),
  },
  getOpenTradeSetByStock: {
    command: 'get_open_trade_set_by_stock',
    mode: 'multi',
    transform: (stock_code: string) => ({ stock_code }),
  },
  calculatePnl: {
    command: 'calculate_trade_set_pnl',
    mode: 'multi',
    transform: (id: number) => ({ id }),
  },
  batchCalculatePnl: {
    command: 'batch_calculate_trade_set_pnl',
    mode: 'multi',
    transform: (ids: number[]) => ({ ids }),
  },
})

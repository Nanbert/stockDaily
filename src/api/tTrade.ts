import { callApi } from './client'
import type { TTradePair, TPairWithDetail } from '../types'

export const tTradeApi = {
  /**
   * 获取做T配对列表
   */
  getTTradePairs: (stock_code?: string): Promise<TTradePair[]> =>
    callApi('get_t_trade_pairs', { stock_code }),

  /**
   * 获取交易集的做T配对（带详细信息）
   */
  getTTradePairsBySet: (id: number): Promise<TPairWithDetail[]> =>
    callApi('get_t_trade_pairs_by_set', { id }),

  /**
   * 创建做T配对
   */
  createTPair: (params: {
    stock_code: string
    buy_trade_id: number
    sell_trade_id: number
    notes?: string
  }): Promise<TTradePair> =>
    callApi('create_t_pair', params),

  /**
   * 删除做T配对
   */
  deleteTPair: (id: number): Promise<void> =>
    callApi('delete_t_pair', { id }),
}

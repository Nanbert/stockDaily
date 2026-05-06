import { createApi } from './factory'
import type { TTradePair, TPairWithDetail } from '../types'

interface TTradeApi {
  /** 获取做T配对列表 */
  getTTradePairs: (stock_code?: string) => Promise<TTradePair[]>
  /** 获取交易集的做T配对（带详细信息） */
  getTTradePairsBySet: (id: number) => Promise<TPairWithDetail[]>
  /** 创建做T配对 */
  createTPair: (params: {
    stock_code: string
    buy_trade_id: number
    sell_trade_id: number
    notes?: string
  }) => Promise<TTradePair>
  /** 删除做T配对 */
  deleteTPair: (id: number) => Promise<void>
}

export const tTradeApi = createApi<TTradeApi>({
  getTTradePairs: 'get_t_trade_pairs',
  getTTradePairsBySet: {
    command: 'get_t_trade_pairs_by_set',
    mode: 'multi',
    transform: (id: number) => ({ id }),
  },
  createTPair: 'create_t_pair',
  deleteTPair: {
    command: 'delete_t_pair',
    mode: 'multi',
    transform: (id: number) => ({ id }),
  },
})

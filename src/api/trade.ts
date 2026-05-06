import { createApi } from './factory'
import type { Trade, CreateTradeDto, UpdateTradeDto } from '../types'

interface TradeApi {
  /** 创建交易 */
  createTrade: (dto: CreateTradeDto) => Promise<Trade>
  /** 获取交易列表 */
  getTrades: (params: {
    start_date?: string
    end_date?: string
    stock_code?: string
    page: number
    pageSize: number
  }) => Promise<[Trade[], number]>
  /** 更新交易 */
  updateTrade: (id: number, dto: UpdateTradeDto) => Promise<Trade>
  /** 删除交易 */
  deleteTrade: (id: number) => Promise<void>
}

export const tradeApi = createApi<TradeApi>({
  createTrade: 'create_trade',
  getTrades: 'get_trades',
  updateTrade: {
    command: 'update_trade',
    mode: 'multi',
    transform: (id: number, dto: UpdateTradeDto) => ({ id, dto }),
  },
  deleteTrade: {
    command: 'delete_trade',
    mode: 'multi',
    transform: (id: number) => ({ id }),
  },
})

import { callApi } from './client'
import type { Trade, CreateTradeDto, UpdateTradeDto } from '../types'

export const tradeApi = {
  /**
   * 创建交易
   */
  createTrade: (dto: CreateTradeDto): Promise<Trade> =>
    callApi('create_trade', { dto }),

  /**
   * 获取交易列表
   */
  getTrades: (params: {
    start_date?: string
    end_date?: string
    stock_code?: string
    page: number
    pageSize: number
  }): Promise<[Trade[], number]> =>
    callApi('get_trades', params),

  /**
   * 更新交易
   */
  updateTrade: (id: number, dto: UpdateTradeDto): Promise<Trade> =>
    callApi('update_trade', { id, dto }),

  /**
   * 删除交易
   */
  deleteTrade: (id: number): Promise<void> =>
    callApi('delete_trade', { id }),
}

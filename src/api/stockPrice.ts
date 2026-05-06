import { callApi } from './client'
import type { StockPrice } from '../types'

export const stockPriceApi = {
  /**
   * 获取股票实时价格（已弃用，使用缓存服务）
   */
  getStockPrice: (stock_code: string): Promise<StockPrice> =>
    callApi('get_stock_price', { stock_code }),

  /**
   * 刷新所有持仓股票的最新价格（从真实API获取，更新数据库，带缓存）
   * 返回：成功更新的股票数量
   */
  refreshAllPrices: (): Promise<number> =>
    callApi('refresh_all_stock_prices'),

  /**
   * 清除价格缓存
   */
  clearCache: (): Promise<void> =>
    callApi('clear_stock_price_cache'),

  /**
   * 获取缓存统计信息（用于调试）
   */
  getCacheStats: (): Promise<[number, string]> =>
    callApi('get_stock_price_cache_stats'),
}

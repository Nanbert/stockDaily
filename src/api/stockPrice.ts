import { createApi } from './factory'

interface StockPriceApi {
  /** 刷新所有持仓股票的最新价格（从真实API获取，更新数据库，带缓存） */
  refreshAllPrices: () => Promise<number>
}

export const stockPriceApi = createApi<StockPriceApi>({
  refreshAllPrices: { command: 'refresh_all_stock_prices', mode: 'none' },
})

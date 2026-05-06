import { callApi } from './client'

export const stockPriceApi = {
  /** 刷新所有持仓股票的最新价格（从真实API获取，更新数据库） */
  refreshAllPrices: (): Promise<number> =>
    callApi('refresh_all_stock_prices'),
}

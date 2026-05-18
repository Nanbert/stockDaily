import { callApi } from './client'

export const stockPriceApi = {
  getCachedPrices: (): Promise<Record<string, { price: number; timestamp: string; stock_name: string }>> =>
    callApi('get_cached_prices'),

  refreshAllPrices: (): Promise<number> =>
    callApi('refresh_all_stock_prices'),
}

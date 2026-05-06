/**
 * 已废弃！价格获取已统一由后端 price_cache_service 处理
 * 使用全局刷新按钮更新所有持仓股票价格
 * 此文件保留仅为兼容旧代码，不应再使用
 */

// 模拟返回空，实际价格从数据库读取
export const getStockPrice = async (_stockCode: string): Promise<number | null> => {
  console.warn('getStockPrice 已废弃，请使用全局刷新按钮更新价格')
  return null
}

export const clearPriceCache = (_stockCode?: string) => {
  console.warn('clearPriceCache 已废弃，请使用 stockPriceApi.clearCache()')
}

export const getCachedPrice = (_stockCode: string): { price: number | null; fetchTime: Date | null } => {
  return { price: null, fetchTime: null }
}

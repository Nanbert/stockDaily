// A股股票列表（新浪API获取，2026-05-19更新）
// 5518条数据，如需更新：
//   curl -s 'https://vip.stock.finance.sina.com.cn/quotes_service/api/json_v2.php/Market_Center.getHQNodeStockCount?node=hs_a'
//   然后用Python脚本分页拉取，替换 stockList.json

import stockListData from './stockList.json'

export interface StockItem {
  code: string
  name: string
}

export const stockList: StockItem[] = stockListData

/**
 * 搜索股票（支持按代码或名称模糊搜索）
 */
export function searchStocks(keyword: string): StockItem[] {
  if (!keyword.trim()) return []

  const lowerKeyword = keyword.toLowerCase()
  return stockList.filter(stock =>
    stock.code.toLowerCase().includes(lowerKeyword) ||
    stock.name.toLowerCase().includes(lowerKeyword)
  )
}

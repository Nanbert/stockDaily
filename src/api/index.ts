/**
 * API 统一入口
 *
 * 使用示例：
 * import { tradeApi, positionApi } from '@/api'
 *
 * // 获取交易列表
 * const [trades, total] = await tradeApi.getTrades({ page: 1, pageSize: 20 })
 *
 * // 创建交易
 * const newTrade = await tradeApi.createTrade({ ... })
 */

export * from './client'
export * from './trade'
export * from './position'
export * from './tTrade'
export * from './tradeSet'
export * from './stats'
export * from './config'
export * from './stockPrice'
export * from './journal'
export * from './stopLoss'
export * from './screener'
export * from './game'
export * from './quote'
export * from './corporateAction'

/**
 * 盈亏格式化工具函数
 *
 * ⚠️ 重要：盈亏计算逻辑已统一移至后端 trade_set_service.rs
 * 前端不再进行任何盈亏计算，只负责展示后端返回的结果
 * 这样可以避免前后端公式不一致的问题
 *
 * 如需修改计算公式，请修改后端的 calculate_real_time_pnl() 函数
 */

import type { TradeSetPnl } from '../types'

/**
 * 格式化盈亏数字（添加正负号和颜色）
 */
export const formatPnl = (pnl: number): { text: string; color: string } => {
  const text = pnl >= 0 ? `+${pnl.toFixed(2)}` : pnl.toFixed(2)
  const color = pnl >= 0 ? '#52c41a' : '#ff4d4f'
  return { text, color }
}

/**
 * 格式化收益率
 */
export const formatYield = (yieldRate: number): { text: string; color: string } => {
  const text = `${yieldRate >= 0 ? '+' : ''}${yieldRate.toFixed(2)}%`
  const color = yieldRate >= 0 ? '#52c41a' : '#ff4d4f'
  return { text, color }
}

/**
 * 计算单个交易的总投入（简单计算，用于持仓汇总，不涉及复杂公式）
 */
export const calculateTotalInvestment = (tradeSet: { avg_cost: number; current_quantity: number }): number => {
  return tradeSet.avg_cost * tradeSet.current_quantity
}

/**
 * @deprecated 请使用后端 tradeSetApi.batchCalculatePnl() 或 tradeSetApi.calculatePnl()
 * 此函数仅用于临时兼容，新代码不应使用
 */
export const calculateAllPnl = (_: any): TradeSetPnl => {
  console.warn('WARNING: calculateAllPnl() is deprecated. Use backend API instead.')
  return {
    hold_fee_ratio: 0,
    hold_fee_total: 0,
    floating_pnl: 0,
    total_pnl: 0,
    total_investment: 0,
    yield_rate: 0,
  }
}

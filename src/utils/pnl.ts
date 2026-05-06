/**
 * 盈亏计算工具函数
 *
 * ⚠️ 公式同步警告
 * 此文件中的计算公式与后端 src-tauri/src/services/trade_set_service.rs
 * 中的 calculate_real_time_pnl() 函数保持完全一致
 * 修改时请务必同步修改两处！
 *
 * 公式清单：
 * 1. 手续费分摊比例 = 持仓数量 / 总买入数量
 * 2. 手续费分摊总额 = (总佣金 + 总过户费) × 分摊比例
 * 3. 浮动盈亏 = (现价 - 平均成本) × 持仓数量
 * 4. 总盈亏 = 做T盈亏 + 浮动盈亏 - 手续费分摊总额
 * 5. 收益率 = 总盈亏 / (平均成本 × 持仓数量) × 100
 *
 * 注意：新代码应优先使用后端统一 API (tradeSetApi.calculatePnl)
 * 本工具函数仅用于列表页等批量计算场景
 */

import type { TradeSet } from '../types'

/**
 * 计算持仓手续费分摊
 * 与后端 trade_set_service.rs:339-343 公式保持一致
 */
export const calculateHoldFee = (tradeSet: TradeSet): { ratio: number; total: number } => {
  const hold_fee_ratio = tradeSet.total_buy_quantity > 0
    ? tradeSet.current_quantity / tradeSet.total_buy_quantity
    : 0
  const hold_fee_total = tradeSet.total_commission * hold_fee_ratio +
                         tradeSet.total_transfer_fee * hold_fee_ratio
  return {
    ratio: hold_fee_ratio,
    total: hold_fee_total,
  }
}

/**
 * 计算浮动盈亏（不含做T）
 * 与后端 trade_set_service.rs:346-353 公式保持一致
 */
export const calculateFloatingPnl = (tradeSet: TradeSet): number => {
  if (!tradeSet.current_price || tradeSet.current_quantity <= 0) {
    return 0
  }
  return (tradeSet.current_price - tradeSet.avg_cost) * tradeSet.current_quantity
}

/**
 * 计算总盈亏
 * 与后端 trade_set_service.rs:356 公式保持一致
 */
export const calculateTotalPnl = (tradeSet: TradeSet): number => {
  const { total: holdFeeTotal } = calculateHoldFee(tradeSet)
  const floatingPnl = calculateFloatingPnl(tradeSet)
  return tradeSet.total_t_pnl + floatingPnl - holdFeeTotal
}

/**
 * 计算总投入
 */
export const calculateTotalInvestment = (tradeSet: TradeSet): number => {
  return tradeSet.avg_cost * tradeSet.current_quantity
}

/**
 * 计算收益率（百分比）
 */
export const calculateYieldRate = (tradeSet: TradeSet): number => {
  const totalInvestment = calculateTotalInvestment(tradeSet)
  if (totalInvestment <= 0) return 0
  const totalPnl = calculateTotalPnl(tradeSet)
  return (totalPnl / totalInvestment) * 100
}

/**
 * 一次性计算所有盈亏指标
 */
export const calculateAllPnl = (tradeSet: TradeSet) => {
  const holdFee = calculateHoldFee(tradeSet)
  const floatingPnl = calculateFloatingPnl(tradeSet)
  const totalPnl = tradeSet.total_t_pnl + floatingPnl - holdFee.total
  const totalInvestment = calculateTotalInvestment(tradeSet)
  const yieldRate = totalInvestment > 0 ? (totalPnl / totalInvestment) * 100 : 0

  return {
    hold_fee_ratio: holdFee.ratio,
    hold_fee_total: holdFee.total,
    floating_pnl: floatingPnl,
    total_pnl: totalPnl,
    total_investment: totalInvestment,
    yield_rate: yieldRate,
  }
}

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

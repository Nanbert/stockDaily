// ========== 从后端自动生成的类型 ==========
// 这些类型由 specta 在 Rust 编译时自动生成，保证前后端一致
export * from './bindings'

// ========== 通用类型 ==========

export interface PaginationParams {
  page: number
  pageSize: number
}

export interface PaginationResult<T> {
  data: T[]
  total: number
}

// ========== 额外的前端类型 ==========

// 交易集实时盈亏计算结果
export interface TradeSetPnl {
  hold_fee_ratio: number     // 持仓手续费分摊比例
  hold_fee_total: number     // 持仓分摊的手续费总额
  floating_pnl: number       // 浮动盈亏（不含做T）
  total_pnl: number          // 总盈亏 = 做T盈亏 + 浮动盈亏 - 持仓手续费
  total_investment: number   // 总投入
  yield_rate: number         // 收益率 (%)
}

// 批量盈亏计算结果（包含交易集ID，用于前端关联）
export interface BatchPnlResult extends TradeSetPnl {
  trade_set_id: number       // 交易集ID，用于前端关联
}

export interface MonthlyPnl {
  month: string
  pnl: number
}

export interface StockPrice {
  code: string
  name: string
  price: number
  change_percent: number
  change_amount: number
  volume: number
  turnover: number
  high: number
  low: number
  open: number
  previous_close: number
}

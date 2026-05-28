// ========== 从后端自动生成的类型 ==========
// 这些类型由 specta 在 Rust 编译时自动生成，保证前后端一致
import * as bindings from './bindings'

// 止损参数（手动定义，因包含 usize 类型无法自动导出）
export interface StopLossParams {
  lookback_period: number
  multiplier: number
  keep_days: number
}

// 从 bindings.ts 重新导出
export type AlgorithmInfo = bindings.AlgorithmInfo

// 重新导出 bindings 中的类型
export type TradeType = bindings.TradeType
export type TradeStatus = bindings.TradeStatus
export type TradeCategory = bindings.TradeCategory
export type SignalType = bindings.SignalType
export type JournalType = bindings.JournalType
export type CreateTradeDto = bindings.CreateTradeDto
export type UpdateTradeDto = bindings.UpdateTradeDto
export type EquityPoint = bindings.EquityPoint
export type CreateTradeSetDto = bindings.CreateTradeSetDto
export type FeeConfig = bindings.FeeConfig
export type UpdateFeeConfigDto = bindings.UpdateFeeConfigDto
export type PriceBar = bindings.PriceBar
export type PositionStopLossAdvice = bindings.PositionStopLossAdvice
export type SignalCount = bindings.SignalCount
export type IndicatorStatistics = bindings.IndicatorStatistics
export type IndicatorSignal = bindings.IndicatorSignal

// 补充 bindings 中缺失的模型类型
export interface Trade {
  id: number
  stock_code: string
  stock_name: string
  trade_type: TradeType
  trade_date: string
  quantity: number
  price: number
  commission: number
  stamp_tax: number
  transfer_fee: number
  notes?: string
  created_at: string
  trade_set_id?: number
}

export interface Position {
  id: number
  stock_code: string
  stock_name: string
  quantity: number
  avg_cost: number
  total_investment: number
  total_realized_pnl: number
  total_t_pnl: number
  t_count: number
  t_success_count: number
  first_buy_date: string
  last_trade_date: string
  created_at: string
  updated_at: string
}

export interface TTradePair {
  id: number
  stock_code: string
  t_date: string
  buy_trade_id: number
  sell_trade_id: number
  t_quantity: number
  t_pnl: number
  t_cost: number
  created_at: string
}

export interface TPairWithDetail extends TTradePair {
  buy_date: string
  buy_price: number
  buy_commission: number
  buy_transfer_fee: number
  sell_date: string
  sell_price: number
  sell_commission: number
  sell_stamp_tax: number
  sell_transfer_fee: number
}

export interface BasicStats {
  total_trades: number
  win_trades: number
  lose_trades: number
  win_rate: number
  total_pnl: number
  avg_pnl: number
  max_profit: number
  max_loss: number
}

// ========== 技术指标相关类型 ==========
// SignalCount, IndicatorStatistics, IndicatorSignal 从 bindings.ts 自动导入

export interface IndicatorHistoryPoint {
  date: string
  rsi?: number | null
  macd_dif?: number | null
  macd_dea?: number | null
  macd_hist?: number | null
  kdj_k?: number | null
  kdj_d?: number | null
  kdj_j?: number | null
  force_raw?: number | null    // 原始强力指数
  force_ema2?: number | null   // 2日EMA平滑（短线）
  force_ema13?: number | null  // 13日EMA平滑（长线）
}

export interface TradeSetIndicatorSignal {
  id: number
  trade_set_id: number
  algorithm_id: string
  signal_date: string
  signal_type: SignalType
  signal_name: string
  signal_tag: string
  indicator_value?: string
  description?: string
  created_at: string
}

export interface TradeSet {
  id: number
  stock_code: string
  stock_name: string
  status: TradeStatus
  start_date: string
  end_date?: string
  current_quantity: number
  avg_cost: number
  total_buy_quantity: number
  total_sell_quantity: number
  total_buy_amount: number
  total_sell_amount: number
  total_commission: number
  total_stamp_tax: number
  total_transfer_fee: number
  net_profit: number
  profit_rate: number
  total_t_pnl: number
  t_count: number
  t_success_count: number
  buy_count: number
  sell_count: number
  hold_days: number
  indicator_stats?: IndicatorStatistics[]
  created_at: string
  updated_at: string
  closed_at?: string
}

export interface TradeSetOperation {
  id: number
  trade_set_id: number
  original_trade_id: number
  trade_type: TradeType
  trade_category: TradeCategory
  trade_date: string
  quantity: number
  price: number
  amount: number
  commission: number
  stamp_tax: number
  transfer_fee: number
  created_at: string
}

export interface TradeJournal {
  id: number
  title: string
  content: string
  stock_code?: string
  stock_name?: string
  trade_id?: number
  trade_set_id?: number
  operation_id?: number
  journal_type: string
  tags?: string
  emotion_score?: number
  execution_score?: number
  action_items?: string
  journal_date: string
  created_at: string
  updated_at: string
}

export interface CreateJournalDto {
  title: string
  content: string
  stock_code?: string | null
  stock_name?: string | null
  trade_id?: number | null
  trade_set_id?: number | null
  operation_id?: number | null
  journal_type: string
  tags?: string | null
  emotion_score?: number | null
  execution_score?: number | null
  action_items?: string | null
  journal_date: string
}

export interface UpdateJournalDto {
  title?: string | null
  content?: string | null
  stock_code?: string | null
  stock_name?: string | null
  trade_id?: number | null
  trade_set_id?: number | null
  operation_id?: number | null
  journal_type?: string | null
  tags?: string | null
  emotion_score?: number | null
  execution_score?: number | null
  action_items?: string | null
  journal_date?: string | null
}

export interface JournalQueryParams {
  stock_code?: string | null
  trade_set_id?: number | null
  journal_type?: string | null
  start_date?: string | null
  end_date?: string | null
  limit?: number | null
  offset?: number | null
}

export interface OperationForLink {
  operation_id: number
  trade_id: number
  trade_set_id: number
  category: string
  date: string
  quantity: number
  price: number
  amount: number
  description: string
}

export interface TradeSetForLink {
  trade_set_id: number
  stock_code: string
  stock_name: string
  start_date: string
  status: string
  operations: OperationForLink[]
}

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

// ========== 策略选股系统 ==========

export interface Watchlist {
  id: number
  stock_code: string
  stock_name: string
  added_reason?: string
  added_at: string
  notes?: string
}

export interface StrategyInfo {
  id: string
  name: string
  description: string
  category: 'trend' | 'reversal' | 'risk' | string
}

export interface StrategyStockResult {
  stock_code: string
  stock_name: string
  weight: number
  signal_type: 'BUY' | 'SELL' | 'HOLD'
  signal_strength: number
  momentum?: number
  rsi?: number
  volatility?: number
}

export interface StrategyResult {
  strategy_name: string
  selected_stocks: StrategyStockResult[]
  execution_time: string
  latest_data_date?: string | null
}

export interface StrategySignal {
  id: number
  strategy_name: string
  stock_code: string
  stock_name: string
  signal_type: 'BUY' | 'SELL' | 'HOLD'
  signal_strength?: number
  weight?: number
  generated_at: string
  is_viewed: boolean
}

// ========== 公司行为类型 ==========

export interface CorporateAction {
  id: number
  trade_set_id: number
  action_date: string
  action_type: 'BONUS' | 'CONVERSION' | 'DIVIDEND'
  ratio_text: string
  ratio_number: number
  note?: string
  created_at: string
}

export interface CreateCorporateActionDto {
  trade_set_id: number
  action_date: string
  action_type: 'BONUS' | 'CONVERSION' | 'DIVIDEND'
  ratio_text: string
  note?: string
}

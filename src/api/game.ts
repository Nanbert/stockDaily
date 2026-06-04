import { callApi } from './client'

export interface TreeState {
  tree_level: number
  total_score: number
  profit_score: number
  t_score: number
  time_score: number
  hold_days: number
  t_success_count: number
  profit_rate: number
}

export interface Badge {
  id: number
  badge_key: string
  badge_name: string
  category: string
  rarity: string
  is_seasonal: boolean
  season: string | null
  unlocked_at: string | null
  progress: number
  is_unlocked: boolean
  created_at: string
}

export interface ConfirmSellResult {
  profit: number
  profit_pct: number
  buy_price: number
  peak_price: number
  peak_profit: number
  peak_profit_rate: number
  buy_time: string
  sell_time: string
  stock_code: string
  stock_name: string
}

export interface TRegret {
  id: number
  stock_code: string
  stock_name: string
  position_id: number | null
  peak_profit: number
  peak_profit_rate: number
  final_profit: number
  regret_amount: number
  peak_time: string
  sell_time: string
  hold_duration_minutes: number | null
  notes: string | null
  created_at: string
}

export interface TReminderResult {
  level: number
  message: string
}

/** T 仔监控类型 */
export enum TMonitorType {
  IntraDay = 'IntraDay',
  AddPosition = 'AddPosition',
}

/** T 仔提醒级别 */
export enum TAlertLevel {
  Rational = 'Rational',
  Warning = 'Warning',
  Critical = 'Critical',
}

/** T 仔监控状态 */
export interface TMonitorState {
  stock_code: string
  stock_name: string
  monitor_type: TMonitorType
  buy_price: number | null
  buy_quantity: number | null
  buy_time: string | null
  current_price: number
  peak_price: number
  profit_amount: number
  profit_percent: number
  drawdown_from_peak: number
  alert_count: number
  hold_duration_minutes: number
  last_update: string
}

/** T 仔提醒信号 */
export interface TMonitorSignal {
  id: string
  stock_code: string
  stock_name: string
  level: TAlertLevel
  message: string
  current_price: number
  profit_percent: number
  drawdown_from_peak: number
  macd_signal: string
  kdj_signal: string
  timestamp: string
  is_read: boolean
}

export const gameApi = {
  /** 获取持仓的投资树状态 */
  getPositionTreeState: (position_id: number): Promise<TreeState> =>
    callApi('get_position_tree_state', { position_id }),

  /** 更新持仓游戏状态 */
  updatePositionGameState: (position_id: number, game_state: string): Promise<void> =>
    callApi('update_position_game_state', { position_id, game_state }),

  /** 获取所有徽章 */
  getAllBadges: (): Promise<Badge[]> =>
    callApi('get_all_badges'),

  /** 解锁徽章 */
  unlockBadge: (badge_key: string): Promise<void> =>
    callApi('unlock_badge', { badge_key }),

  /** 创建做T后悔记录 */
  createTRegret: (data: {
    stock_code: string
    stock_name: string
    position_id?: number
    peak_profit: number
    peak_profit_rate: number
    final_profit: number
    regret_amount: number
    peak_time: string
    sell_time: string
  }): Promise<number> =>
    callApi('create_t_regret', { dto: data }),

  /** 获取某股票的历史后悔次数 */
  getRegretCount: (stock_code: string): Promise<number> =>
    callApi('get_regret_count', { stock_code }),

  /** 获取所有后悔记录 */
  getAllRegrets: (): Promise<TRegret[]> =>
    callApi('get_all_regrets'),

  /** 检查T仔提醒 */
  checkTReminder: (data: {
    stock_code: string
    current_profit: number
    current_profit_rate: number
    peak_profit: number
    hold_minutes: number
  }): Promise<TReminderResult> =>
    callApi('check_t_reminder', data),

  /** 重新计算所有徽章进度 */
  recalculateAllBadgesProgress: (): Promise<void> =>
    callApi('recalculate_all_badges_progress'),

  /** 获取已解锁但还未庆祝的徽章 */
  getNewlyUnlockedBadges: (): Promise<Badge[]> =>
    callApi('get_newly_unlocked_badges'),

  /** 标记徽章为已庆祝 */
  markBadgesCelebrated: (ids: number[]): Promise<void> =>
    callApi('mark_badges_celebrated', { ids }),

  /** 开始监控做T */
  tMonitorStart: (data: {
    stockCode: string
    stockName: string
    monitorType: TMonitorType
    buyPrice?: number
    buyQuantity?: number
  }): Promise<void> =>
    callApi('t_monitor_start', data),

  /** 停止监控 */
  tMonitorStop: (stockCode: string): Promise<void> =>
    callApi('t_monitor_stop', { stockCode }),

  /** 刷新所有监控股票价格 */
  tMonitorRefreshPrices: (): Promise<TMonitorSignal[]> =>
    callApi('t_monitor_refresh_prices'),

  /** 获取未读信号 */
  tMonitorGetUnreadSignals: (): Promise<TMonitorSignal[]> =>
    callApi('t_monitor_get_unread_signals'),

  /** 获取所有监控中的股票 */
  tMonitorGetMonitoringStocks: (): Promise<TMonitorState[]> =>
    callApi('t_monitor_get_monitoring_stocks'),

  /** 确认买入价格 */
  tMonitorConfirmBuyPrice: (stockCode: string, buyPrice: number): Promise<void> =>
    callApi('t_monitor_confirm_buy_price', { stockCode, buyPrice }),

  /** 确认卖出 */
  tMonitorConfirmSell: (stockCode: string, sellPrice: number): Promise<ConfirmSellResult> =>
    callApi('t_monitor_confirm_sell', { stockCode, sellPrice }),

  /** 清空所有监控（收盘后） */
  tMonitorClearAll: (): Promise<void> =>
    callApi('t_monitor_clear_all'),
}

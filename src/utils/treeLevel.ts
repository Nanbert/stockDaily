import { Position } from '@/types'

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

export function calculateTreeLevel(
  position: Position,
  prices?: Record<string, { price: number }>
): { level: number; state: TreeState } {
  const effectivePrice = prices?.[position.stock_code]?.price
  const profitRate = effectivePrice
    ? (effectivePrice - position.avg_cost) / position.avg_cost
    : 0

  const profitScore = Math.min(Math.max(profitRate * 5 * 100, 0), 100)
  const tNetSuccess = 2 * position.t_success_count - position.t_count
  const tScore = tNetSuccess > 0 ? Math.min(tNetSuccess * 10, 100) : 0

  let holdDays = 0
  if (position.first_buy_date) {
    const start = new Date(position.first_buy_date)
    const now = new Date()
    holdDays = Math.floor((now.getTime() - start.getTime()) / (1000 * 60 * 60 * 24))
  }
  const timeScore = Math.min(holdDays * 1.33, 100)

  const totalScore = profitScore * 0.5 + tScore * 0.3 + timeScore * 0.2

  let level = 1
  if (totalScore > 20) level = 2
  if (totalScore > 40) level = 3
  if (totalScore > 60) level = 4
  if (totalScore > 80) level = 5

  return {
    level,
    state: {
      tree_level: level,
      total_score: totalScore,
      profit_score: profitScore,
      t_score: tScore,
      time_score: timeScore,
      hold_days: holdDays,
      t_success_count: position.t_success_count,
      profit_rate: profitRate,
    },
  }
}

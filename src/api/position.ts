import { callApi } from './client'
import type { Position } from '../types'

export const positionApi = {
  /**
   * 获取所有持仓
   */
  getPositions: (): Promise<Position[]> =>
    callApi('get_positions'),

  /**
   * 获取单个持仓
   */
  getPositionByCode: (stock_code: string): Promise<Position> =>
    callApi('get_position_by_code', { stock_code }),

  /**
   * 更新持仓价格
   */
  updatePositionPrice: (stock_code: string, current_price: number): Promise<Position> =>
    callApi('update_position_price', { stock_code, current_price }),
}

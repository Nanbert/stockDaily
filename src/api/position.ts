import { createApi } from './factory'
import type { Position } from '../types'

interface PositionApi {
  /** 获取所有持仓 */
  getPositions: () => Promise<Position[]>
  /** 获取单个持仓 */
  getPositionByCode: (stock_code: string) => Promise<Position>
  /** 更新持仓价格 */
  updatePositionPrice: (stock_code: string, current_price: number) => Promise<Position>
}

export const positionApi = createApi<PositionApi>({
  getPositions: { command: 'get_positions', mode: 'none' },
  getPositionByCode: {
    command: 'get_position_by_code',
    mode: 'multi',
    transform: (stock_code: string) => ({ stock_code }),
  },
  updatePositionPrice: {
    command: 'update_position_price',
    mode: 'multi',
    transform: (stock_code: string, current_price: number) => ({ stock_code, current_price }),
  },
})

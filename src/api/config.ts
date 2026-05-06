import { callApi } from './client'
import type { FeeConfig, UpdateFeeConfigDto } from '../types'

export const configApi = {
  /**
   * 获取费率配置
   */
  getFeeConfig: (): Promise<FeeConfig> =>
    callApi('get_fee_config'),

  /**
   * 更新费率配置
   */
  updateFeeConfig: (dto: UpdateFeeConfigDto): Promise<FeeConfig> =>
    callApi('update_fee_config', { dto }),
}

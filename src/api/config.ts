import { callApi } from './client'
import type { FeeConfig, UpdateFeeConfigDto } from '../types'

export const configApi = {
  /** 获取费率配置 */
  getFeeConfig: (): Promise<FeeConfig> =>
    callApi('get_fee_config'),

  /** 更新费率配置 */
  updateFeeConfig: (dto: UpdateFeeConfigDto): Promise<FeeConfig> =>
    callApi('update_fee_config', { dto }),

  /** 通用：读取 boolean 配置 */
  getBoolConfig: (key: string, defaultValue = false): Promise<boolean> =>
    callApi('get_bool_config', { key, default: defaultValue }),

  /** 通用：写入 boolean 配置 */
  setBoolConfig: (key: string, value: boolean): Promise<void> =>
    callApi('set_bool_config', { key, value }),
}

import { createApi } from './factory'
import type { FeeConfig, UpdateFeeConfigDto } from '../types'

interface ConfigApi {
  /** 获取费率配置 */
  getFeeConfig: () => Promise<FeeConfig>
  /** 更新费率配置 */
  updateFeeConfig: (dto: UpdateFeeConfigDto) => Promise<FeeConfig>
}

export const configApi = createApi<ConfigApi>({
  getFeeConfig: { command: 'get_fee_config', mode: 'none' },
  updateFeeConfig: 'update_fee_config',
})

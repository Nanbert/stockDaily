import { callApi } from './client'
import type { CorporateAction, CreateCorporateActionDto } from '../types'

export const corporateActionApi = {
  /** 获取某交易集的所有公司行为记录 */
  getActions: (tradeSetId: number): Promise<CorporateAction[]> =>
    callApi('get_corporate_actions', { tradeSetId }),

  /** 添加公司行为 */
  addAction: (dto: CreateCorporateActionDto): Promise<CorporateAction> =>
    callApi('add_corporate_action', { dto }),

  /** 删除公司行为（自动反向回退） */
  deleteAction: (id: number): Promise<void> =>
    callApi('delete_corporate_action', { id }),
}
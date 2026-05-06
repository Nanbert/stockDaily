import { callApi } from './client'

export interface TradeJournal {
  id: number
  title: string
  content: string
  stockCode?: string
  stockName?: string
  tradeId?: number
  tradeSetId?: number
  journalType: string
  tags?: string
  emotionScore?: number
  executionScore?: number
  actionItems?: string
  journalDate: string
  createdAt: string
  updatedAt: string
}

export interface CreateJournalDto {
  title: string
  content: string
  stockCode?: string
  stockName?: string
  tradeId?: number
  tradeSetId?: number
  journalType: string
  tags?: string
  emotionScore?: number
  executionScore?: number
  actionItems?: string
  journalDate: string
}

export interface UpdateJournalDto {
  title?: string
  content?: string
  stockCode?: string
  stockName?: string
  tradeId?: number
  tradeSetId?: number
  journalType?: string
  tags?: string
  emotionScore?: number
  executionScore?: number
  actionItems?: string
  journalDate?: string
}

export interface JournalQueryParams {
  stockCode?: string
  tradeSetId?: number
  journalType?: string
  startDate?: string
  endDate?: string
  tags?: string
  limit?: number
  offset?: number
}

export const journalTypeOptions = [
  { value: 'BUY_ANALYSIS', label: '买入分析' },
  { value: 'HOLD_OBSERVATION', label: '持仓观察' },
  { value: 'SELL_REFLECTION', label: '卖出反思' },
  { value: 'DAILY_REVIEW', label: '每日复盘' },
  { value: 'GENERAL', label: '通用记录' },
]

export function getJournalTypeLabel(type: string): string {
  const found = journalTypeOptions.find(opt => opt.value === type)
  return found ? found.label : type
}

export const journalApi = {
  createJournal: async (dto: CreateJournalDto): Promise<TradeJournal> => {
    return callApi('create_journal', { dto })
  },

  getJournalById: async (id: number): Promise<TradeJournal> => {
    return callApi('get_journal_by_id', { id })
  },

  updateJournal: async (id: number, dto: UpdateJournalDto): Promise<TradeJournal> => {
    return callApi('update_journal', { id, dto })
  },

  deleteJournal: async (id: number): Promise<void> => {
    return callApi('delete_journal', { id })
  },

  getJournals: async (params: JournalQueryParams = {}): Promise<TradeJournal[]> => {
    return callApi('get_journals', { params })
  },

  getJournalsByTradeSet: async (id: number): Promise<TradeJournal[]> => {
    return callApi('get_journals_by_trade_set', { id })
  },

  getAllTags: async (): Promise<string[]> => {
    return callApi('get_all_journal_tags')
  },
}

import { callApi } from './client'

// 前端使用的 camelCase 类型
export interface TradeJournal {
  id: number
  title: string
  content: string
  stockCode?: string
  stockName?: string
  tradeId?: number
  tradeSetId?: number
  operationId?: number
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
  operationId?: number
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
  operationId?: number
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
  limit?: number
  offset?: number
  tags?: string
}

export interface OperationForLink {
  operationId: number
  tradeId: number
  tradeSetId: number
  category: string
  date: string
  quantity: number
  price: number
  amount: number
  description: string
}

export interface TradeSetForLink {
  tradeSetId: number
  stockCode: string
  stockName: string
  startDate: string
  status: string
  operations: OperationForLink[]
}

export interface StockOption {
  stockCode: string
  stockName: string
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

// 后端返回的 snake_case 类型
interface TradeJournalSnake {
  id: number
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
  created_at: string
  updated_at: string
}

interface CreateJournalDtoSnake {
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

interface UpdateJournalDtoSnake {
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

interface JournalQueryParamsSnake {
  stock_code?: string | null
  trade_set_id?: number | null
  journal_type?: string | null
  start_date?: string | null
  end_date?: string | null
  limit?: number | null
  offset?: number | null
  tags?: string | null
}

interface OperationForLinkSnake {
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

interface TradeSetForLinkSnake {
  trade_set_id: number
  stock_code: string
  stock_name: string
  start_date: string
  status: string
  operations: OperationForLinkSnake[]
}

interface StockOptionSnake {
  stock_code: string
  stock_name: string
}

// 转换函数
function snakeToCamel(obj: TradeJournalSnake): TradeJournal {
  return {
    id: obj.id,
    title: obj.title,
    content: obj.content,
    stockCode: obj.stock_code ?? undefined,
    stockName: obj.stock_name ?? undefined,
    tradeId: obj.trade_id ?? undefined,
    tradeSetId: obj.trade_set_id ?? undefined,
    operationId: obj.operation_id ?? undefined,
    journalType: obj.journal_type,
    tags: obj.tags ?? undefined,
    emotionScore: obj.emotion_score ?? undefined,
    executionScore: obj.execution_score ?? undefined,
    actionItems: obj.action_items ?? undefined,
    journalDate: obj.journal_date,
    createdAt: obj.created_at,
    updatedAt: obj.updated_at,
  }
}

function camelToSnakeCreate(dto: CreateJournalDto): CreateJournalDtoSnake {
  return {
    title: dto.title,
    content: dto.content,
    stock_code: dto.stockCode ?? null,
    stock_name: dto.stockName ?? null,
    trade_id: dto.tradeId ?? null,
    trade_set_id: dto.tradeSetId ?? null,
    operation_id: dto.operationId ?? null,
    journal_type: dto.journalType as any,
    tags: dto.tags ?? null,
    emotion_score: dto.emotionScore ?? null,
    execution_score: dto.executionScore ?? null,
    action_items: dto.actionItems ?? null,
    journal_date: dto.journalDate,
  }
}

function camelToSnakeUpdate(dto: UpdateJournalDto): UpdateJournalDtoSnake {
  return {
    title: dto.title ?? null,
    content: dto.content ?? null,
    stock_code: dto.stockCode ?? null,
    stock_name: dto.stockName ?? null,
    trade_id: dto.tradeId ?? null,
    trade_set_id: dto.tradeSetId ?? null,
    operation_id: dto.operationId ?? null,
    journal_type: dto.journalType as any,
    tags: dto.tags ?? null,
    emotion_score: dto.emotionScore ?? null,
    execution_score: dto.executionScore ?? null,
    action_items: dto.actionItems ?? null,
    journal_date: dto.journalDate ?? null,
  }
}

function camelToSnakeQuery(params: JournalQueryParams): JournalQueryParamsSnake {
  return {
    stock_code: params.stockCode ?? null,
    trade_set_id: params.tradeSetId ?? null,
    journal_type: params.journalType ?? null,
    start_date: params.startDate ?? null,
    end_date: params.endDate ?? null,
    limit: params.limit ?? null,
    offset: params.offset ?? null,
    tags: params.tags ?? null,
  }
}

function convertOperationForLink(op: OperationForLinkSnake): OperationForLink {
  return {
    operationId: op.operation_id,
    tradeId: op.trade_id,
    tradeSetId: op.trade_set_id,
    category: op.category,
    date: op.date,
    quantity: op.quantity,
    price: op.price,
    amount: op.amount,
    description: op.description,
  }
}

function convertTradeSetForLink(ts: TradeSetForLinkSnake): TradeSetForLink {
  return {
    tradeSetId: ts.trade_set_id,
    stockCode: ts.stock_code,
    stockName: ts.stock_name,
    startDate: ts.start_date,
    status: ts.status,
    operations: ts.operations.map(convertOperationForLink),
  }
}

function convertStockOption(so: StockOptionSnake): StockOption {
  return {
    stockCode: so.stock_code,
    stockName: so.stock_name,
  }
}

export const journalApi = {
  createJournal: async (dto: CreateJournalDto): Promise<TradeJournal> => {
    const result = await callApi<TradeJournalSnake>('create_journal', { dto: camelToSnakeCreate(dto) })
    return snakeToCamel(result)
  },

  getJournalById: async (id: number): Promise<TradeJournal> => {
    const result = await callApi<TradeJournalSnake>('get_journal_by_id', { id })
    return snakeToCamel(result)
  },

  updateJournal: async (id: number, dto: UpdateJournalDto): Promise<TradeJournal> => {
    const result = await callApi<TradeJournalSnake>('update_journal', { id, dto: camelToSnakeUpdate(dto) })
    return snakeToCamel(result)
  },

  deleteJournal: async (id: number): Promise<void> => {
    return callApi('delete_journal', { id })
  },

  getJournals: async (params: JournalQueryParams = {}): Promise<TradeJournal[]> => {
    const result = await callApi<TradeJournalSnake[]>('get_journals', { params: camelToSnakeQuery(params) })
    return result.map(snakeToCamel)
  },

  getJournalsByTradeSet: async (id: number): Promise<TradeJournal[]> => {
    const result = await callApi<TradeJournalSnake[]>('get_journals_by_trade_set', { id })
    return result.map(snakeToCamel)
  },

  getAllTags: async (): Promise<string[]> => {
    return callApi('get_all_journal_tags')
  },

  // 获取可关联操作列表
  getOperationsForJournalLink: async (tradeSetId: number): Promise<OperationForLink[]> => {
    const result = await callApi<OperationForLinkSnake[]>('get_operations_for_journal_link', { tradeSetId })
    return result.map(convertOperationForLink)
  },

  // 获取所有可关联的完整交易列表（带操作）
  getTradeSetsForJournalLink: async (): Promise<TradeSetForLink[]> => {
    const result = await callApi<TradeSetForLinkSnake[]>('get_trade_sets_for_journal_link')
    return result.map(convertTradeSetForLink)
  },

  // 获取所有股票代码和名称（用于下拉选择）
  getAllStocks: async (): Promise<StockOption[]> => {
    const result = await callApi<StockOptionSnake[]>('get_all_stocks')
    return result.map(convertStockOption)
  },
}

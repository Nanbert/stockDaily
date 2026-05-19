import { callApi } from './client'

export interface Quote {
  id: number
  content: string
  isActive: boolean
  createdAt: string
}

export const quoteApi = {
  /** 获取所有 active quote */
  getQuotes(): Promise<Quote[]> {
    return callApi('get_quotes')
  },

  /** 随机获取一条 active quote */
  getRandomQuote(): Promise<Quote | null> {
    return callApi('get_random_quote')
  },

  /** 新增 quote */
  createQuote(content: string): Promise<void> {
    return callApi('create_quote', { content })
  },

  /** 删除 quote（软删除） */
  deleteQuote(id: number): Promise<void> {
    return callApi('delete_quote', { id })
  },
}

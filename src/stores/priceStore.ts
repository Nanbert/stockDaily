import { create } from 'zustand'
import { callApi } from '@/api/client'

export interface CachedPrice {
  price: number
  timestamp: string
  stock_name: string
}

interface PriceStore {
  prices: Record<string, CachedPrice>
  loading: boolean
  fetchPrices: () => Promise<void>
  getPrice: (stockCode: string) => CachedPrice | undefined
  startAutoRefresh: () => void
  stopAutoRefresh: () => void
}

let refreshTimer: ReturnType<typeof setInterval> | null = null

export const usePriceStore = create<PriceStore>((set, get) => ({
  prices: {},
  loading: false,

  fetchPrices: async () => {
    set({ loading: true })
    try {
      const prices = await callApi('get_cached_prices')
      set({ prices: prices as Record<string, CachedPrice> })
    } catch (e) {
      console.error('获取价格缓存失败:', e)
    } finally {
      set({ loading: false })
    }
  },

  getPrice: (stockCode: string) => {
    return get().prices[stockCode]
  },

  startAutoRefresh: () => {
    if (refreshTimer) return
    get().fetchPrices()
    refreshTimer = setInterval(() => {
      get().fetchPrices()
    }, 10000)
  },

  stopAutoRefresh: () => {
    if (refreshTimer) {
      clearInterval(refreshTimer)
      refreshTimer = null
    }
  },
}))

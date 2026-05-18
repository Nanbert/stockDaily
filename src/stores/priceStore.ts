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

function isTradingHours(): boolean {
  const now = new Date()
  const hours = now.getHours()
  const minutes = now.getMinutes()
  const timeInMinutes = hours * 60 + minutes
  const isMorning = timeInMinutes >= 9 * 60 + 30 && timeInMinutes <= 11 * 60 + 30
  const isAfternoon = timeInMinutes >= 13 * 60 && timeInMinutes <= 15 * 60
  return isMorning || isAfternoon
}

export const usePriceStore = create<PriceStore>((set, get) => ({
  prices: {},
  loading: false,

  fetchPrices: async () => {
    if (!isTradingHours()) return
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

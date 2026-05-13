import { create } from 'zustand'
import { configApi } from '@/api/config'

export const GAME_KEYS = {
  TREE: 'game_investment_tree_enabled',
  T_BIRD: 'game_t_bird_enabled',
  BADGES: 'game_badges_enabled',
} as const

interface GameSettingsState {
  treeEnabled: boolean
  tBirdEnabled: boolean
  badgesEnabled: boolean
  loaded: boolean
  load: () => Promise<void>
  set: (key: keyof typeof GAME_KEYS, value: boolean) => Promise<void>
}

export const useGameSettings = create<GameSettingsState>((set) => ({
  treeEnabled: false,
  tBirdEnabled: false,
  badgesEnabled: false,
  loaded: false,
  load: async () => {
    const [tree, tBird, badges] = await Promise.all([
      configApi.getBoolConfig(GAME_KEYS.TREE, false),
      configApi.getBoolConfig(GAME_KEYS.T_BIRD, false),
      configApi.getBoolConfig(GAME_KEYS.BADGES, false),
    ])
    set({ treeEnabled: tree, tBirdEnabled: tBird, badgesEnabled: badges, loaded: true })
  },
  set: async (key, value) => {
    const configKey = GAME_KEYS[key]
    await configApi.setBoolConfig(configKey, value)
    if (key === 'TREE') set({ treeEnabled: value })
    else if (key === 'T_BIRD') set({ tBirdEnabled: value })
    else if (key === 'BADGES') set({ badgesEnabled: value })
  },
}))

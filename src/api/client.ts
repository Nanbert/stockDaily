import { invoke } from '@tauri-apps/api/core'

/**
 * 安全调用 Tauri 命令
 * @param command 命令名
 * @param args 参数
 * @returns Promise<T>
 */
export async function callApi<T>(command: string, args?: Record<string, unknown>): Promise<T> {
  try {
    return await invoke<T>(command, args)
  } catch (error) {
    console.error(`API Error [${command}]:`, error)
    throw error
  }
}

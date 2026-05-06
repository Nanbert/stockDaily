import { invoke } from '@tauri-apps/api/core'
import { message } from 'antd'

/**
 * API 调用配置
 */
export interface CallApiOptions {
  /** 是否显示错误提示，默认 true */
  showError?: boolean
  /** 重试次数，默认 0（不重试） */
  retries?: number
  /** 重试间隔（毫秒），默认 1000 */
  retryDelay?: number
  /** 超时时间（毫秒），默认 30000 */
  timeout?: number
}

/**
 * 带超时的 Promise 包装
 */
const withTimeout = <T>(promise: Promise<T>, ms: number): Promise<T> => {
  return new Promise((resolve, reject) => {
    const timeoutId = setTimeout(() => {
      reject(new Error(`API 调用超时 (${ms}ms)`))
    }, ms)

    promise
      .then((result) => {
        clearTimeout(timeoutId)
        resolve(result)
      })
      .catch((error) => {
        clearTimeout(timeoutId)
        reject(error)
      })
  })
}

/**
 * 延迟函数
 */
const delay = (ms: number): Promise<void> => new Promise(resolve => setTimeout(resolve, ms))

/**
 * 安全调用 Tauri 命令
 * @param command 命令名
 * @param args 参数
 * @param options 调用选项
 * @returns Promise<T>
 */
export async function callApi<T>(
  command: string,
  args?: Record<string, unknown>,
  options?: CallApiOptions
): Promise<T> {
  const {
    showError = true,
    retries = 0,
    retryDelay = 1000,
    timeout = 30000,
  } = options || {}

  let lastError: unknown = null

  // 重试逻辑
  for (let attempt = 0; attempt <= retries; attempt++) {
    try {
      const result = await withTimeout(invoke<T>(command, args), timeout)
      return result
    } catch (error) {
      lastError = error
      console.error(`API Error [${command}] (attempt ${attempt + 1}/${retries + 1}):`, error)

      // 如果还有重试机会，等待后重试
      if (attempt < retries) {
        await delay(retryDelay)
        continue
      }

      // 最后一次失败，显示错误
      if (showError) {
        const errorMessage = error instanceof Error
          ? error.message
          : '未知错误'
        message.error(`操作失败: ${errorMessage}`)
      }
    }
  }

  throw lastError
}

/**
 * 批量调用 API（自动合并重复请求，减少后端压力）
 * 暂未实现，预留接口
 */
export const batchCallApi = {
  // TODO: 实现请求合并和批处理
}

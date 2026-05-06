import { callApi, CallApiOptions } from './client'

/**
 * 参数模式：
 * - 'single': 单个参数对象 (args) => callApi(command, args)
 * - 'multi': 多个参数，需要转换 (a, b, c) => callApi(command, { a, b, c })
 * - 'none': 无参数 () => callApi(command)
 */
type ParamMode = 'single' | 'multi' | 'none'

/**
 * API 端点定义类型
 *
 * 支持多种定义方式：
 * 1. 字符串：直接映射命令名，单参数模式
 * 2. 对象：支持参数转换函数和选项
 */
type EndpointDefinition =
  | string
  | {
      command: string
      mode?: ParamMode
      transform?: (...args: any[]) => Record<string, any> | undefined
      options?: CallApiOptions
    }

/**
 * API 配置类型
 */
type ApiConfig<T extends Record<string, any>> = {
  [K in keyof T]: EndpointDefinition
}

/**
 * 创建 API 实例的工厂函数
 *
 * @param config API 端点配置
 * @returns 类型安全的 API 对象
 *
 * @example
 * const tradeApi = createApi<TradeApi>({
 *   createTrade: 'create_trade',
 *   getTrades: 'get_trades',
 * })
 */
export function createApi<T extends Record<string, any>>(
  config: ApiConfig<T>
): T {
  const api: Record<string, any> = {}

  for (const [key, definition] of Object.entries(config)) {
    if (typeof definition === 'string') {
      // 默认：单参数模式
      api[key] = (args?: any) => callApi(definition, args)
    } else {
      const { command, mode = 'single', transform, options } = definition

      switch (mode) {
        case 'none':
          // 无参数模式
          api[key] = () => callApi(command, undefined, options)
          break
        case 'multi':
          // 多参数模式：需要 transform 函数将多个参数转换为对象
          api[key] = (...args: any[]) => {
            const params = transform ? transform(...args) : undefined
            return callApi(command, params, options)
          }
          break
        default:
          // 单参数模式（默认）
          api[key] = (args?: any) => {
            const params = transform ? transform(args) : args
            return callApi(command, params, options)
          }
      }
    }
  }

  return api as T
}


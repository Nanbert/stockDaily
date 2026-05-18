# 共享价格缓存设计

## 背景

当前股票价格在多个模块中独立获取：
- 左侧持仓面板：从 DB 读 `positions.current_price`，手动按钮刷新
- 仪表盘 Dashboard：从 DB 读
- 止损监控 PositionList：从 DB 读，手动「刷新止损」按钮
- T 监控 TMonitorWidget：自己调 `fetch_latest_price`，独立刷新
- FarmPage：从 DB 读

问题：数据源分散、重复 HTTP 请求、需要手动触发刷新。

## 目标

- 单一价格数据源，所有模块共享同一份实时价格
- 自动 10 秒更新，删除所有手动刷新价格按钮
- 交易时间（9:30-11:30, 13:00-15:00）才轮询，非交易时间不浪费请求

## 架构

### 后端：内存缓存 + 后台定时刷新

```
src-tauri/src/services/price_cache_service.rs:
  - static PRICE_CACHE: Lazy<Arc<Mutex<HashMap<String, CachedPrice>>>>
  - CachedPrice { price: f64, timestamp: String, stock_name: String }
  - spawn_price_cache_refresher(): 启动后台任务，每10s刷新所有持仓价格
  - get_all_prices(): 返回当前缓存快照

src-tauri/src/commands/stock_price.rs:
  - get_cached_prices(): Tauri command，前端调用入口

src-tauri/src/main.rs:
  - 启动时调用 spawn_price_cache_refresher()
  - 注册 get_cached_prices command
```

### 前端：Zustand store 统一管理

```
src/stores/priceStore.ts:
  - usePriceStore: { prices: Record<string, CachedPrice>, loading: boolean }
  - fetchPrices(): 调用 get_cached_prices 更新 store
  - getPrice(stockCode): 获取单只股票价格
  - 每10s自动轮询（仅交易时间）

各页面：
  - 从 usePriceStore 读价格，覆盖/补充 DB 的 current_price
  - 删除各自的刷新逻辑和按钮
```

## 具体改动

### 1. 后端 price_cache_service.rs（重写）

- 新增内存缓存结构体和全局静态
- 后台定时任务遍历 positions 表获取持仓股票代码，调用 `fetch_latest_price` 更新缓存
- `get_all_prices()` 返回 `HashMap<String, CachedPrice>`
- 错误处理：单只股票失败不影响其他

### 2. 后端 commands/stock_price.rs（新增命令）

- `get_cached_prices() -> HashMap<String, CachedPrice>` — 读取缓存

### 3. 后端 main.rs

- `invoke_handler!` 中注册 `get_cached_prices`
- 应用启动时调用 `spawn_price_cache_refresher()`（在 DB 初始化之后）

### 4. 前端 stores/priceStore.ts（新建）

- Zustand store，维护 prices map
- `startAutoRefresh()` / `stopAutoRefresh()` 控制轮询
- 交易时间判断：9:30-11:30, 13:00-15:00
- 页面可见性变化时立即刷新一次

### 5. 各页面改造

| 文件 | 改动 |
|------|------|
| `layout/index.tsx` | 删除「刷新价格」按钮，持仓价格从 store 读取；`loadPositions` 后 merge store 价格 |
| `pages/PositionList.tsx` | 从 store 读取价格覆盖 DB 值 |
| `pages/Dashboard.tsx` | 同上 |
| `pages/FarmPage.tsx` | 同上 |
| `components/TMonitorWidget.tsx` | 从 store 读价格，不再独立调用 `fetch_latest_price` |
| `src/api/stockPrice.ts` | 替换为 `get_cached_prices` 调用 |

### 6. 删除

- `stockPriceApi.refreshAllPrices()` 及对应的后端 `refresh_all_stock_prices` command
- 所有手动刷新价格按钮和 handler

## 数据流

```
后端后台（每10s）:
  positions 表 → 获取股票代码 → fetch_latest_price() → 更新 PRICE_CACHE

前端（每10s）:
  usePriceStore.fetchPrices() → get_cached_prices() → 更新 store prices

页面组件:
  usePriceStore().getPrice(code) → { price, timestamp } → 渲染
```

## 错误处理

- 后端：单只股票价格获取失败只 warn 日志，不中断其他
- 前端：API 失败时 store 保持上次缓存价格，页面不崩溃
- 非交易时间：前后端均不主动刷新，减少无意义请求

## 风险与缓解

| 风险 | 缓解 |
|------|------|
| 后台刷新频率过高被封 IP | 10s 间隔 + 仅交易时间 |
| 缓存与 DB 不一致 | 缓存仅用于前端展示，DB 仍保留（原有计算逻辑不受影响）|
| Tauri 启动初期缓存为空 | store loading 状态 + fallback 到 DB 值 |

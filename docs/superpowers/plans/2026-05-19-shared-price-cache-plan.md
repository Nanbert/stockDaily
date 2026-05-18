# 共享价格缓存实现计划

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 建立后端内存价格缓存 + 前端 Zustand store，所有模块共享同一份 10 秒自动更新的价格数据，删除所有手动刷新按钮。

**Architecture:** 后端用 `Arc<Mutex<HashMap>>`（与现有 `stock_data_service.rs` 中 KLINE_CACHE 同模式）做内存缓存，后台 spawn 异步任务每 10 秒刷新持仓价格；前端用 Zustand store 每 10 秒调用后端缓存接口，各页面从 store 读价格。

**Tech Stack:** Rust (Tauri v2, tokio, once_cell, std::sync::Mutex), React + TypeScript + Zustand

---

## 文件变更清单

| 操作 | 文件 | 职责 |
|------|------|------|
| 重写 | `src-tauri/src/services/price_cache_service.rs` | 内存缓存 + 后台定时刷新 + 读取接口 |
| 改写 | `src-tauri/src/commands/stock_price.rs` | 新增 `get_cached_prices` 命令，保留旧命令兼容过渡 |
| 修改 | `src-tauri/src/main.rs` | 注册新命令 + 启动后台刷新任务 |
| 新建 | `src/stores/priceStore.ts` | Zustand store，10s 自动轮询 |
| 修改 | `src/api/stockPrice.ts` | API 改为调用 `get_cached_prices` |
| 修改 | `src/components/layout/index.tsx` | 删除刷新按钮，持仓面板用 store 价格 |
| 修改 | `src/pages/PositionList.tsx` | 从 store 读价格 |
| 修改 | `src/pages/Dashboard.tsx` | 从 store 读价格 |
| 修改 | `src/pages/FarmPage.tsx` | 从 store 读价格 |
| 修改 | `src/components/TMonitorWidget.tsx` | 从 store 读价格 |

---

### Task 1: 后端价格缓存服务

**Files:**
- Modify: `src-tauri/src/services/price_cache_service.rs`

- [ ] **Step 1: 重写 price_cache_service.rs**

替换现有全部内容为：

```rust
use std::collections::HashMap;
use std::sync::Arc;
use std::sync::Mutex;
use once_cell::sync::Lazy;
use tokio::time::{sleep, Duration};
use crate::services::stock_data_service::fetch_latest_price;
use crate::db::get_db_pool;
use crate::utils::error::Result;

#[derive(Debug, Clone, serde::Serialize, specta::Type)]
pub struct CachedPrice {
    pub price: f64,
    pub timestamp: String,
    pub stock_name: String,
}

pub static PRICE_CACHE: Lazy<Arc<Mutex<HashMap<String, CachedPrice>>>> =
    Lazy::new(|| Arc::new(Mutex::new(HashMap::new())));

/// 启动后台定时刷新任务（每10秒刷新持仓价格）
pub fn spawn_price_cache_refresher() {
    tokio::spawn(async {
        // 等待数据库初始化
        sleep(Duration::from_secs(3)).await;

        loop {
            if let Ok(updated) = refresh_cache_once().await {
                tracing::debug!("价格缓存刷新完成，更新 {} 只股票", updated);
            }
            sleep(Duration::from_secs(10)).await;
        }
    });
}

/// 执行一次价格刷新
async fn refresh_cache_once() -> Result<usize> {
    let pool = match get_db_pool() {
        Ok(p) => p,
        Err(e) => {
            tracing::warn!("获取数据库连接失败: {}", e);
            return Ok(0);
        }
    };

    let positions: Vec<(String, String)> = match sqlx::query_as(
        "SELECT stock_code, stock_name FROM positions ORDER BY created_at"
    )
    .fetch_all(pool)
    .await
    {
        Ok(rows) => rows,
        Err(e) => {
            tracing::warn!("查询持仓失败: {}", e);
            return Ok(0);
        }
    };

    let mut updated = 0;
    let cache = PRICE_CACHE.clone();

    for (stock_code, stock_name) in positions {
        match fetch_latest_price(&stock_code).await {
            Ok(price) if price > 0.0 => {
                let now = chrono::Local::now().format("%H:%M:%S").to_string();
                cache.lock().unwrap().insert(stock_code, CachedPrice {
                    price,
                    timestamp: now,
                    stock_name,
                });
                updated += 1;
            }
            Err(e) => {
                tracing::warn!("获取价格失败 {}: {}", stock_code, e);
            }
            _ => {}
        }
    }

    Ok(updated)
}

/// 读取当前所有缓存价格
pub fn get_all_prices() -> HashMap<String, CachedPrice> {
    PRICE_CACHE.lock().unwrap().clone()
}

/// 刷新所有持仓股票的价格并更新到数据库（保留旧接口兼容）
pub async fn refresh_all_position_prices() -> Result<usize> {
    refresh_cache_once().await
}
```

注意：
- 使用 `std::sync::Mutex`，与 `stock_data_service.rs:162` 的 KLINE_CACHE 同模式
- `CachedPrice` 加上 `serde::Serialize` 和 `specta::Type` 以支持 Tauri 命令返回
- `refresh_all_position_prices` 保留供旧 command 调用

---

### Task 2: 后端新增 Tauri 命令

**Files:**
- Modify: `src-tauri/src/commands/stock_price.rs`

- [ ] **Step 1: 改写 stock_price.rs**

替换现有全部内容为：

```rust
use crate::services::price_cache_service::{get_all_prices, refresh_all_position_prices, CachedPrice};
use crate::utils::error::Result;
use std::collections::HashMap;

/// 读取当前所有缓存价格（前端轮询接口）
#[tauri::command]
pub fn get_cached_prices() -> HashMap<String, CachedPrice> {
    get_all_prices()
}

/// 刷新所有持仓股票的最新价格（保留兼容接口）
#[tauri::command]
pub async fn refresh_all_stock_prices() -> Result<usize> {
    refresh_all_position_prices().await
}
```

---

### Task 3: 注册命令 + 启动后台任务

**Files:**
- Modify: `src-tauri/src/main.rs`

- [ ] **Step 1: 在 main.rs 的 invoke_handler 中注册新命令**

在现有的 `commands::stock_price::refresh_all_stock_prices,` 旁边添加：

```rust
commands::stock_price::get_cached_prices,
```

完整 invoke_handler 新增后该段为：

```rust
            commands::stock_price::refresh_all_stock_prices,
            commands::stock_price::get_cached_prices,
```

- [ ] **Step 2: 在 main.rs 的 setup 中启动后台刷新任务**

在 `setup` 闭包中，数据库初始化成功后 spawn 后台任务。找到以下代码块（约第 129-133 行）：

```rust
                match db::init_db_pool(&db_path_str).await {
                    Ok(_) => tracing::info!("Database initialized successfully"),
                    Err(e) => tracing::error!("Failed to initialize database: {}", e),
                }
```

在 `Ok(_)` 分支中添加后台任务启动：

```rust
                match db::init_db_pool(&db_path_str).await {
                    Ok(_) => {
                        tracing::info!("Database initialized successfully");
                        // 启动价格缓存后台刷新任务
                        crate::services::price_cache_service::spawn_price_cache_refresher();
                    }
                    Err(e) => tracing::error!("Failed to initialize database: {}", e),
                }
```

不需要在 main.rs 中额外 import，因为使用的是 `crate::services::price_cache_service`（`services` mod 已在 `mod services;` 中声明）。

---

### Task 4: 前端价格 Store

**Files:**
- Create: `src/stores/priceStore.ts`
- Create: `src/stores/index.ts`
- Modify: `src/api/stockPrice.ts`

- [ ] **Step 1: 创建 `src/stores/` 目录**

```bash
mkdir -p src/stores
```

- [ ] **Step 2: 创建 priceStore.ts**

```typescript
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

/** 判断当前是否在交易时间内 */
function isTradingHours(): boolean {
  const now = new Date()
  const hours = now.getHours()
  const minutes = now.getMinutes()
  const timeInMinutes = hours * 60 + minutes
  // 上午 9:30 - 11:30, 下午 13:00 - 15:00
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
    // 立即获取一次
    get().fetchPrices()
    // 每10秒刷新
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
```

- [ ] **Step 3: 创建 stores/index.ts**

```typescript
export { usePriceStore } from './priceStore'
```

- [ ] **Step 4: 修改 src/api/stockPrice.ts**

替换为：

```typescript
import { callApi } from './client'

export const stockPriceApi = {
  /** 读取后端缓存的最新价格 */
  getCachedPrices: (): Promise<Record<string, { price: number; timestamp: string; stock_name: string }>> =>
    callApi('get_cached_prices'),

  /** 刷新所有持仓价格（兼容旧接口） */
  refreshAllPrices: (): Promise<number> =>
    callApi('refresh_all_stock_prices'),
}
```

---

### Task 5: 启动价格自动刷新（layout 入口）

**Files:**
- Modify: `src/components/layout/index.tsx`

- [ ] **Step 1: 在 AppLayout 组件中启动自动刷新**

在现有的 `useEffect` 附近（约第 134 行），添加价格 store 的自动刷新启动逻辑。找到 setup 相关的 useEffect，在其中加入：

```typescript
import { usePriceStore } from '@/stores'

// 在 AppLayout 组件内，添加一个新的 useEffect：
  const startPriceRefresh = usePriceStore(s => s.startAutoRefresh)
  const stopPriceRefresh = usePriceStore(s => s.stopAutoRefresh)

  useEffect(() => {
    startPriceRefresh()
    return () => stopPriceRefresh()
  }, [startPriceRefresh, stopPriceRefresh])
```

- [ ] **Step 2: 删除刷新价格按钮及相关状态**

删除以下内容：
- `const [refreshing, setRefreshing] = useState(false)` （第 36 行）
- `handleRefreshPrices` 函数（第 154-167 行）
- `stockPriceApi` 的 import（第 18 行改为 `import { positionApi, tradeSetApi, stopLossApi } from '@/api'`）
- `ReloadOutlined` 的 import（第 14 行）
- 所有 `onClick={handleRefreshPrices}` 的按钮（约第 302、347、355 行附近）

- [ ] **Step 3: 左侧持仓面板价格从 store 读取**

修改 `loadPositions` 加载后的数据处理，将 store 中的价格 merge 进去。在 `loadPositions` 函数中，获取 positions 后：

```typescript
  const { prices } = usePriceStore()

  // 在 loadPositions 的 setPositions 调用前，merge 缓存价格：
  const mergedPositions = (positions as PositionInfo[]).map(p => ({
    ...p,
    current_price: prices[p.stock_code]?.price ?? p.current_price,
    updated_at: prices[p.stock_code]?.timestamp ?? p.updated_at,
  }))
  setPositions(mergedPositions)
```

---

### Task 6: Dashboard 使用 store 价格

**Files:**
- Modify: `src/pages/Dashboard.tsx`

- [ ] **Step 1: 在 Dashboard 中引入 store 并覆盖价格**

读取当前 Dashboard.tsx 完整内容，找到加载 positions 的位置。在获取 positions 后，用 store 价格覆盖：

```typescript
import { usePriceStore } from '@/stores'

// 在组件内：
const prices = usePriceStore(s => s.prices)

// 在计算 profit 等逻辑处，使用 store 价格替代 position.current_price：
const effectivePrice = prices[position.stock_code]?.price ?? position.current_price
```

具体替换位置：
- 第 31-32 行：`profitRate` 计算中的 `position.current_price` → 用 `effectivePrice`
- 第 152 行：`buyPrice: position?.current_price || 0` → `buyPrice: effectivePrice || 0`
- 第 194-195 行：`p.current_price` → 用 store 价格

---

### Task 7: PositionList 使用 store 价格

**Files:**
- Modify: `src/pages/PositionList.tsx`

- [ ] **Step 1: 在 PositionList 中引入 store 并覆盖价格**

```typescript
import { usePriceStore } from '@/stores'

// 在组件内：
const prices = usePriceStore(s => s.prices)
```

替换以下位置：
- 第 30 行附近的 `current_price: number` 类型定义 — 保持，但渲染时覆盖
- 第 73-74 行：表格列 `dataIndex: 'current_price'` — 改用 `render` 函数从 store 取
- 第 93-94 行：`profitRate` 计算
- 第 308 行：`current_price: sz.current_price`
- 第 319 行：`sz.current_price <= sz.stop_loss_price`

在表格列定义中，改用 render：

```typescript
{
  title: '当前价',
  dataIndex: 'current_price',
  key: 'current_price',
  render: (_: any, record: any) => {
    const cachedPrice = prices[record.stock_code]?.price
    const displayPrice = cachedPrice ?? record.current_price
    return displayPrice ? displayPrice.toFixed(2) : '--'
  },
}
```

---

### Task 8: FarmPage 使用 store 价格

**Files:**
- Modify: `src/pages/FarmPage.tsx`

- [ ] **Step 1: 在 FarmPage 中引入 store 并覆盖价格**

```typescript
import { usePriceStore } from '@/stores'

// 在组件内：
const prices = usePriceStore(s => s.prices)
```

替换：
- 第 37-38 行：`profitRate` 计算
- 第 236-237 行：`currentProfit` 计算

每处都用 `prices[position.stock_code]?.price ?? position.current_price` 替代 `position.current_price`。

---

### Task 9: TMonitorWidget 使用 store 价格

**Files:**
- Modify: `src/components/TMonitorWidget.tsx`

- [ ] **Step 1: 在 TMonitorWidget 中引入 store 并覆盖价格**

```typescript
import { usePriceStore } from '@/stores'

// 在组件内：
const prices = usePriceStore(s => s.prices)
```

替换：
- 第 458 行：`¥{stock.current_price.toFixed(2)}` → 用 store 价格
- 第 471 行：`defaultValue={stock.current_price}` → 用 store 价格
- 第 479 行：`stock.current_price` fallback → 用 store 价格

在渲染函数中，对每个 stock 计算：

```typescript
const displayPrice = prices[stock.stock_code]?.price ?? stock.current_price
```

---

### Task 10: 最终验证

**Files:** 全局

- [ ] **Step 1: TypeScript 类型检查**

```bash
npm run build
```

确保无类型错误。

- [ ] **Step 2: 检查是否还有遗漏的刷新按钮**

```bash
grep -rn "刷新价格\|refreshAllPrices\|handleRefreshPrices" src/
```

确认全部删除。

- [ ] **Step 3: 检查是否还有直接调用 `fetch_latest_price` 的 T Monitor 代码**

T Monitor 的 `t_monitor_refresh_prices` 命令仍然独立调用 `fetch_latest_price`，这是 T 监控自身的逻辑（包含信号判定），不需要改动。但 TMonitorWidget 页面的价格显示应该改从 store 读取。

- [ ] **Step 4: 提交**

```bash
git add -A
git commit -m "feat: 共享价格缓存 + 前端自动刷新

- 后端：内存缓存 + 后台每10秒刷新持仓价格
- 前端：Zustand store 统一管理，各页面自动读取
- 删除所有手动刷新价格按钮

Co-Authored-By: Claude Opus 4.7 <noreply@anthropic.com>"
```

---

## 实现顺序说明

Tasks 按数字顺序执行，每个 Task 完成后应能独立编译/运行。Task 1-3 完成后后端可编译通过；Task 4 完成后前端可启动；Task 5-9 逐步将各页面迁移到 store。

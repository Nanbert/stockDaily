# 投资农场增强：交易日志簿 + T仔智慧罐子 + 悬浮窗quote

## 概述

在现有农场页面中融入两个新功能：交易日志簿（种植手札）和 T仔智慧罐子（quote管理），并通过 T仔悬浮窗随机展示 quote 提醒。

### 优先级保证

- **最高**：新买入时的做T监控提醒（弹窗确认）
- **次高**：T仔信号（打脸/吐槽）— 面板中的信号列表
- **最低**：随机quote — 仅在用户活跃且无上述提醒时触发

---

## 1. 数据库变更

### 1.1 新迁移文件 `0017_add_quotes.sql`

```sql
CREATE TABLE IF NOT EXISTS quotes (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    content TEXT NOT NULL,
    is_active INTEGER NOT NULL DEFAULT 1,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

-- 预置默认 quote
INSERT INTO quotes (content) VALUES
    ('永远不要预测走势'),
    ('截断亏损，让利润奔跑'),
    ('市场永远是对的，错的只有你自己'),
    ('别人贪婪我恐惧，别人恐惧我贪婪'),
    ('耐心是投资者最好的朋友');
```

### 1.2 无需新迁移的交易日志

`trade_journals` 表已存在（迁移 0005），无需新建，直接复用。

---

## 2. 后端（Rust）

### 2.1 数据模型 `db/models.rs`

新增 `Quote` 结构体：

```rust
pub struct Quote {
    pub id: i64,
    pub content: String,
    pub is_active: bool,
    pub created_at: String,
}
```

### 2.2 数据库查询 `db/queries.rs`

新增 quote 相关查询：
- `get_active_quotes()` — 获取所有 active quote
- `create_quote(content: String)` — 新增 quote
- `delete_quote(id: i64)` — 软删除（设置 is_active = 0）
- `get_random_quote()` — 随机返回一条 active quote

### 2.3 服务层（可选，直接 command 层调用 queries）

逻辑简单，直接在 command 层调用 queries 即可，无需单独 service 文件。

### 2.4 命令 `commands/quote.rs`（新建）

三个命令：
- `get_quotes` — 获取所有 active quote
- `create_quote` — 新增
- `delete_quote` — 删除
- `get_random_quote` — 随机一条（T仔用）

在 `main.rs` 注册命令。

---

## 3. 前端

### 3.1 API 封装 `src/api/quote.ts`（新建）

```typescript
export interface Quote { id: number; content: string; isActive: boolean; createdAt: string }
export const quoteApi = {
  getQuotes(): Promise<Quote[]>
  createQuote(content: string): Promise<void>
  deleteQuote(id: number): Promise<void>
  getRandomQuote(): Promise<Quote | null>
}
```

### 3.2 农场页面改造 `src/pages/FarmPage.tsx`

在现有布局中插入两个新区域，从上到下顺序：

```
1. 🌲 我的森林（已有，不变）
2. 🍯 T仔的智慧罐子（新增）
3. 🌲 主力仓位树 + 农场等级/徽章（已有，不变）
4. 📖 种植手札 - 交易日志（新增）
5. 后悔记录（已有，不变）
```

#### 3.2.1 智慧罐子组件

内嵌在 FarmPage 中的子组件，不是独立页面：
- 标题：🍯 T仔的智慧罐子
- 输入框 + 添加按钮
- 已添加的 quote 列表，每条可删除
- 样式：淡黄色背景卡片，圆角，与农场风格一致

#### 3.2.2 种植手札组件

内嵌子组件，复用现有 TradeJournal 的 CRUD 逻辑：
- 标题：📖 种植手札
- 新建/编辑/删除日志的按钮和表单
- 表格展示日志列表
- 详情用 Modal 查看
- 可关联持仓中的股票

### 3.3 T仔悬浮窗 quote 展示 `src/components/TMonitorWidget.tsx`

#### 3.3.1 悬浮球气泡展示

- 新增状态：`showingQuote: string | null`
- 定时器逻辑：用户活跃后延迟 2-5 分钟随机触发（每次随机间隔，避免规律感）
- 触发后在悬浮球旁边弹出一个小气泡，显示一条 quote，停留 4 秒后消失
- 触发条件：
  - 无未读 signals（signals.length === 0）
  - 有至少一条 active quote
  - 用户有活跃行为（mousemove / click / scroll）

#### 3.3.2 用户活跃检测

- 监听 mousemove、click、scroll 事件
- 活跃后设置一个 `isUserActive` flag
- 如果 `isUserActive` 为 true 且无活跃定时器，启动一个 2-5 分钟随机延迟的定时器
- 定时器触发时：调用 `getRandomQuote`，显示气泡 4 秒，清除 active flag
- 在定时器触发前如果用户再次活跃，重置定时器

#### 3.3.3 气泡样式

- 固定在悬浮球上方或旁边
- 小气泡样式，带三角指向 T仔
- 最大宽度 200px，文字 12px，淡黄色背景
- 4 秒后淡出消失

---

## 4. 文件变更清单

### 新建文件
- `src-tauri/migrations/0017_add_quotes.sql`
- `src-tauri/src/commands/quote.rs`
- `src/api/quote.ts`

### 修改文件
- `src-tauri/src/db/models.rs` — 新增 Quote
- `src-tauri/src/db/queries.rs` — 新增 quote 查询
- `src-tauri/src/main.rs` — 注册 quote 命令
- `src/pages/FarmPage.tsx` — 插入智慧罐子和种植手札
- `src/components/TMonitorWidget.tsx` — 新增 quote 气泡展示
- `src/api/index.ts`（如存在）— 导出 quoteApi

---

## 5. 错误处理

- quote 获取失败时 T仔静默不展示，不影响主功能
- 智慧罐子添加/删除失败时显示 antd message.error
- 日志簿加载失败时显示空状态提示

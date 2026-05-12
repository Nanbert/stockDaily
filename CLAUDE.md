# CLAUDE.md

本文件为 Claude Code (claude.ai/code) 提供代码库工作指导。

## 项目概览

**Stock Daily** - 一款股票交易记录桌面应用，提供交易记录管理、持仓跟踪、做T分析、风险监控功能。技术栈：Tauri v2 + React + TypeScript + SQLite。

## 快速开始命令

```bash
# 安装依赖
npm install

# 启动开发模式（前端 + Tauri）
npm run tauri dev

# 构建生产版本
npm run tauri build

# 仅前端（快速UI测试）
npm run dev

# TypeScript 类型检查
npm run build
```

## 架构设计

### 高层结构

```
stockDaily/
├── src/                      # 前端（React + TypeScript）
│   ├── pages/               # 路由页面
│   ├── components/          # 可复用组件
│   ├── api/                 # Tauri API 封装
│   ├── utils/               # 工具函数（股价获取等）
│   └── types/               # TypeScript 类型定义
│
├── src-tauri/               # 后端（Rust + Tauri）
│   ├── src/
│   │   ├── main.rs         # 应用入口、命令注册
│   │   ├── commands/       # Tauri 命令（API 层）
│   │   ├── services/       # 业务逻辑层
│   │   ├── db/             # 数据库连接 + 模型
│   │   └── utils/          # 错误处理、工具函数
│   └── migrations/         # SQLx 数据库迁移
│
└── python/                  # 独立数据脚本
    ├── fetch_data.py       # AKShare 股价和信号获取
    └── db_utils.py         # 数据库工具
```

### 核心架构模式

1. **命令模式**：`commands/` - 调用服务的薄适配层，负责参数验证
2. **服务层**：`services/` - 核心业务逻辑，事务管理
3. **模型层**：`db/models.rs` - 数据库实体、DTO、类型转换
4. **前端API封装**：`src/api/` - Tauri `invoke` 调用的类型安全包装

### 数据库设计

- **trades** - 独立的买入/卖出交易记录
- **trade_sets** - 完整持仓生命周期（建仓 → 持有 → 平仓）
- **trade_set_operations** - 每个完整交易的操作明细
- **positions** - 当前持仓及成本
- **t_trade_pairs** - 做T配对记录
- **stock_signals** - 技术面/消息面信号
- **risk_alerts** - 风险评分快照

### 完整交易系统

完整交易（Trade Set）是整个数据模型的核心：
- 代表一只股票持仓的完整生命周期
- 状态：`OPEN | CLOSED`
- 聚合所有买卖操作，计算盈亏，跟踪做T记录
- 操作类型：INIT（首次建仓）、ADD（加仓）、T_BUY/T_SELL、CLOSE（平仓）

## 开发规范

### Tauri 命令约定

⚠️ **⚠️ 高频踩坑：参数名自动转换 ⚠️**

**Tauri 会自动做 camelCase ↔ snake_case 的双向转换！**

| 后端参数名 (Rust: snake_case) | 前端必须传 (TypeScript: camelCase) |
|--------------------------------|------------------------------------|
| `id`                           | `{ id }` ✅ |
| `stock_code`                   | `{ stockCode }` ✅ |
| `trade_set_id`                 | `{ tradeSetId }` ✅ |
| `strategy_name`                | `{ strategyName }` ✅ |

**✅ 正确示例：**

后端 (Rust):
```rust
pub async fn add_to_watchlist(
    stock_code: String,    // snake_case
    stock_name: String,    // snake_case
) -> Result<Watchlist> {
```

前端 (TypeScript):
```typescript
callApi('add_to_watchlist', {
  stockCode: '600000',    // camelCase
  stockName: '浦发银行',  // camelCase
})
```

**❌ 错误示例（会报错 "missing required key"）：**
```typescript
callApi('add_to_watchlist', {
  stock_code: '600000',   // ❌ 不能用 snake_case
  stock_name: '浦发银行', // ❌ 不能用 snake_case
})
```

**💡 最佳实践：全部统一用 `id`！**

后端所有单参数查询函数：
```rust
pub async fn get_xxx_by_id(id: i64) -> ...   // ✅ 永远用 `id`
pub async fn calculate_xxx(id: i64) -> ...   // ✅ 永远用 `id`
```

前端调用也用 `{ id }`，100% 不会错：
```typescript
callApi('get_trade_set_by_id', { id })        // ✅
callApi('calculate_trade_set_pnl', { id })    // ✅
```

**为什么？**
- `id` 本身就是单音节，没有大小写问题
- 避免搞混 `trade_set_id` 和 `tradeSetId` 的转换关系
- 代码更简洁统一

---

2. **错误处理**：使用 `utils/error.rs` 中的 `AppError` 保证错误类型一致
   - 数据库错误封装 sqlx::Error
   - NotFound 用于记录不存在
   - Validation 用于输入验证失败

3. **数据库操作**：使用 SQLx 编译时检查查询。绝对不要用字符串拼接 SQL。

### 前端约定

1. **API 层**：始终使用 `src/api/` 包装器，不要直接调用 `invoke`
2. **类型安全**：充分利用 `src/types/` 中的 TypeScript 类型
3. **状态管理**：全局状态用 Zustand，局部状态用 useState
4. **UI 组件**：统一使用 Ant Design 组件保持一致性

### Python 脚本

`python/` 目录包含独立的工具脚本（不与 Tauri 集成）：
- `fetch_data.py` - 使用 AKShare 获取实时股价和技术指标信号
- `init_trade_sets.py` - 完整交易的一次性数据迁移脚本

这些脚本直接连接到与 Tauri 应用相同的 SQLite 数据库。
这只是临时脚本，处于项目开始的辅助工具，无需对其代码做优化，或架构设计
这些脚本与app核心逻辑无关，只是进行数据库的数据导入与计算

## 数据库位置

应用会在以下位置自动创建/使用数据库：
- **Linux**: `~/.local/share/com.stockdaily.app/stock_daily.db`
- **macOS**: `~/Library/Application Support/com.stockdaily.app/stock_daily.db`
- **Windows**: `%APPDATA%\com.stockdaily.app\stock_daily.db`

测试时，Python 脚本也支持项目根目录下的本地 `test_db.db` 文件。

## 常见工作流程

### 添加新功能

1. 如需数据库变更，添加新的迁移文件（`migrations/` 目录下增量 SQL 文件）
2. 在 `db/models.rs` 中添加模型结构体
3. 在 `services/` 中实现业务逻辑
4. 在 `commands/` 中添加 Tauri 命令
5. 在 `main.rs` 的 invoke_handler! 宏中注册命令
6. 在 `src/api/` 中添加 TypeScript 包装器
7. 在 `src/pages/` 中实现 UI 页面

### 处理完整交易相关逻辑

修改交易相关代码时注意：
- 同时更新 trades 表和 trade_set_operations 表
- 考虑重新计算持仓成本
- 做T配对会影响成本计算，注意浮点数精度问题
- 修改多张表时在 service 层使用事务

## 核心算法参考

来自 `README.md`：

**风险评分**：使用时间衰减函数 e^(-days/30) - 近期信号权重更高
**做T成功判定**：扣除所有费用（佣金、印花税、过户费）后净利润 > 0

## 重要说明

1. **数据库初始化**：应用启动时在独立异步任务中初始化。如果早期 API 调用失败，可能是 DB 尚未准备完成。
2. **SQLx 迁移**：数据库初始化时自动运行迁移。切勿修改已存在的迁移文件，永远创建新的。
3. **日期格式**：全系统统一使用 ISO 格式 YYYY-MM-DD。
4. **费率计算**：默认佣金 0.03%、印花税 0.05%（仅卖出）、过户费 0.001% - 可在设置中配置。

## 交互说明
1. 当我说明一个想法时，不要立刻修改代码，而是先阐述修改计划，向我确认
2. 实现某个功能时，不要使用示例数据或mock data，询问我如何获取数据，向我确认
# 重构和优化
1. 做任何重构或优化前，请仔细思考一下，是否适合当前项目，是否属于过度优化，是否过度抽象了
2. 重构优化过程中，不要忽略未使用的代码，请仔细确保安全后删除它们
# git
1. commit之前，请确保编译通过，并向用户确认

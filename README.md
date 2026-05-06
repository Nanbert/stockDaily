# Stock Daily - 股票交易记录桌面应用

一款基于 Tauri 2 + React + TypeScript + SQLite 的个人股票交易记录管理工具。

## ✨ 功能特性

- 📊 **交易记录管理** - 记录每一笔买入和卖出
- 📈 **完整交易周期** - 追踪从建仓到平仓的完整交易过程
- 💰 **持仓管理** - 实时查看当前持仓和成本
- 📉 **做T配对** - 自动识别和计算做T交易的盈亏
- 🔔 **信号系统** - 记录技术面和消息面信号
- 📝 **交易日志** - 记录交易心得和反思
- 🛡️ **止损跟踪** - 算法驱动的止损价格计算
- 📈 **统计分析** - 胜率、盈亏、月度收益等统计

## 🛠️ 技术栈

| 层 | 技术 |
|---|---|
| **前端** | React 18 + TypeScript + Ant Design + Vite |
| **后端** | Rust + Tauri 2 + SQLx |
| **数据库** | SQLite |
| **类型安全** | Specta - Rust → TypeScript 自动类型生成 |

## 🚀 快速开始

### 前置依赖

```bash
# Node.js 18+
node --version

# Rust 工具链
cargo --version
```

### 开发模式

```bash
# 安装依赖
npm install

# 启动开发模式（前端 + Tauri）
npm run tauri dev

# 仅前端开发（快速调试UI）
npm run dev
```

### 构建生产版本

```bash
npm run tauri build
```

## 📁 项目结构

```
stockDaily/
├── src/                      # 前端代码
│   ├── pages/               # 页面组件
│   ├── components/          # 可复用组件
│   ├── api/                 # Tauri API 封装
│   ├── types/               # TypeScript 类型
│   │   ├── bindings.ts      # 自动生成（来自 Rust）
│   │   └── index.ts         # 类型导出
│   └── utils/               # 工具函数
├── src-tauri/               # 后端 Rust 代码
│   ├── src/
│   │   ├── main.rs         # 应用入口 + 类型生成
│   │   ├── commands/       # Tauri 命令
│   │   ├── services/       # 业务逻辑
│   │   ├── db/             # 数据库模型 + 连接
│   │   └── utils/          # 错误处理等
│   ├── migrations/         # SQLx 迁移文件
│   └── Cargo.toml
├── python/                  # 独立脚本（数据导入等）
└── package.json
```

## 💾 数据库位置

应用自动在以下位置创建数据库：

| 平台 | 路径 |
|------|------|
| Linux | `~/.local/share/com.stockdaily.app/stock_daily.db` |
| macOS | `~/Library/Application Support/com.stockdaily.app/stock_daily.db` |
| Windows | `%APPDATA%\com.stockdaily.app\stock_daily.db` |

## 🔒 类型安全

本项目使用 **Specta** 实现前后端类型自动同步：

```rust
// Rust 后端
#[derive(Serialize, Deserialize, Type)]
pub struct Trade {
    pub trade_type: TradeType,  // 枚举
    pub trade_category: Option<TradeCategory>,
}
```

```typescript
// 自动生成到 src/types/bindings.ts
export type TradeType = "BUY" | "SELL"
export type TradeCategory = "INIT" | "ADD" | "T_BUY" | "T_SELL" | "CLOSE"
```

每次修改 Rust 结构体后重新编译，前端类型自动更新。

## 📦 备份策略

> ⚠️ **重要：交易数据是你的个人资产，请定期备份！**

推荐的备份方式：

1. **应用内自动备份** - 每次启动时自动备份到 `backups/` 目录
2. **Python 脚本** - `python/backup_db.py` 手动备份
3. **云盘同步** - 软链接 backup 目录到 Dropbox / 坚果云等
4. **加密 Git 备份** - 敏感数据加密后提交（不要直接提交 .db 文件）

## 📄 开发规范

- 数据库修改：永远创建新的 migration，不要修改已有文件
- API 调用：始终使用 `src/api/` 封装，不要直接 invoke
- 类型修改：修改 Rust 模型后重新编译，类型会自动同步到前端
- Git 提交：`.gitignore` 已配置保护数据库，绝对不要提交敏感数据

## ⚠️ 安全提醒

✅ **已保护的文件类型**（不会被 Git 提交）：
- `*.db` - SQLite 数据库
- `backups/` - 备份目录
- `*.csv` - 数据导出文件
- `*.json` - 数据导出文件
- `*.enc` - 加密备份

❌ **永远不要做**：
- 不要把 `stock_daily.db` 提交到 Git
- 不要把未加密的交易数据上传到公开仓库
- 不要在配置文件中写敏感信息明文

## 📄 许可证

MIT License

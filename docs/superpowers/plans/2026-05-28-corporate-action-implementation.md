# 公司行为调整实现计划

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 为持仓系统添加分红送股的公司行为录入与自动成本调整功能

**Architecture:** 新增 corporate_actions 数据表记录公司行为，录入后在事务中自动重算 trade_sets 的 avg_cost 和 current_quantity。前端在持仓详情页展示历史记录并提供录入弹窗。展示价格始终为实际市场价，P&L 用调整后的成本 vs 实际现价计算。

**Tech Stack:** Rust (Tauri + SQLx), React + TypeScript + Ant Design, SQLite

---

## 文件清单

| 操作 | 文件路径 | 职责 |
|------|----------|------|
| 新建 | `src-tauri/migrations/0018_create_corporate_actions.sql` | 数据库迁移 |
| 修改 | `src-tauri/src/db/models.rs` | 新增 CorporateAction 及相关 DTO |
| 修改 | `src-tauri/src/db/mod.rs` | 导出新模型类型 |
| 新建 | `src-tauri/src/services/corporate_action_service.rs` | 核心计算+事务逻辑 |
| 修改 | `src-tauri/src/services/mod.rs` | 注册新服务模块 |
| 新建 | `src-tauri/src/commands/corporate_action.rs` | Tauri 命令层 |
| 修改 | `src-tauri/src/commands/mod.rs` | 注册新命令模块 |
| 修改 | `src-tauri/src/main.rs` | 注册命令到 invoke_handler |
| 新建 | `src/api/corporateAction.ts` | 前端 API 封装 |
| 修改 | `src/types/index.ts` | 新增 TypeScript 类型 |
| 修改 | `src/pages/ClosedTradeDetail.tsx` | 持仓详情页展示公司行为历史 + 录入入口 |

---

### Task 1: 数据库迁移

**Files:**
- Create: `src-tauri/migrations/0018_create_corporate_actions.sql`

- [ ] **Step 1: 创建迁移文件**

```sql
-- 0018_create_corporate_actions.sql
-- 公司行为记录表（送股、转增、派息）

CREATE TABLE corporate_actions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    trade_set_id INTEGER NOT NULL REFERENCES trade_sets(id),
    action_date TEXT NOT NULL,
    action_type TEXT NOT NULL,
    ratio_text TEXT NOT NULL,
    ratio_number REAL NOT NULL,
    note TEXT,
    created_at TEXT DEFAULT (datetime('now'))
);

CREATE INDEX idx_corporate_actions_trade_set_id ON corporate_actions(trade_set_id);
```

- [ ] **Step 2: 验证迁移可编译**

运行: `cd src-tauri && cargo check`
预期: 编译通过（迁移文件会在编译时被 SQLx 检查）

---

### Task 2: Rust 模型定义

**Files:**
- Modify: `src-tauri/src/db/models.rs` (line 680, 在 Quote 结构体后添加)
- Modify: `src-tauri/src/main.rs` (line 32, 添加类型导出)

- [ ] **Step 1: 在 models.rs 末尾添加公司行为模型**

在 `Quote` 结构体定义之后添加以下代码：

```rust
// ========== 公司行为系统 ==========

#[derive(Debug, Clone, Copy, Serialize, Deserialize, sqlx::Type, PartialEq, Eq, Type)]
#[sqlx(type_name = "TEXT")]
pub enum CorporateActionType {
    #[sqlx(rename = "BONUS")]
    #[serde(rename = "BONUS")]
    Bonus,       // 送股
    #[sqlx(rename = "CONVERSION")]
    #[serde(rename = "CONVERSION")]
    Conversion,  // 转增
    #[sqlx(rename = "DIVIDEND")]
    #[serde(rename = "DIVIDEND")]
    Dividend,    // 派息（现金分红）
}

#[derive(Debug, Clone, Serialize, Deserialize, FromRow, Type)]
#[serde(rename_all = "snake_case")]
pub struct CorporateAction {
    pub id: i64,
    pub trade_set_id: i64,
    pub action_date: String,
    pub action_type: CorporateActionType,
    pub ratio_text: String,
    pub ratio_number: f64,
    pub note: Option<String>,
    pub created_at: String,
}

#[derive(Debug, Deserialize, Type)]
pub struct CreateCorporateActionDto {
    pub trade_set_id: i64,
    pub action_date: String,
    pub action_type: CorporateActionType,
    pub ratio_text: String,
    pub note: Option<String>,
}

impl CreateCorporateActionDto {
    pub fn validate(&self) -> Result<(), String> {
        if self.action_date.trim().is_empty() {
            return Err("除权日期不能为空".to_string());
        }
        if chrono::NaiveDate::parse_from_str(&self.action_date, "%Y-%m-%d").is_err() {
            return Err("日期格式必须是 YYYY-MM-DD".to_string());
        }
        if self.ratio_text.trim().is_empty() {
            return Err("比例描述不能为空".to_string());
        }
        Ok(())
    }

    /// 解析 ratio_text 得到 ratio_number
    /// "10送5" -> 0.5, "10派3元" -> 0.3, "10转3" -> 0.3
    pub fn parse_ratio(&self) -> Result<f64, String> {
        let text = self.ratio_text.trim();
        let re = regex::Regex::new(r"(\d+)\s*送\s*(\d+)").map_err(|e| format!("正则表达式错误: {}", e))?;
        if let Some(caps) = re.captures(text) {
            let base: f64 = caps.get(1).unwrap().as_str().parse().map_err(|_| "解析失败")?;
            let ratio: f64 = caps.get(2).unwrap().as_str().parse().map_err(|_| "解析失败")?;
            return Ok(ratio / base);
        }

        let re = regex::Regex::new(r"(\d+)\s*转\s*(\d+)").map_err(|e| format!("正则表达式错误: {}", e))?;
        if let Some(caps) = re.captures(text) {
            let base: f64 = caps.get(1).unwrap().as_str().parse().map_err(|_| "解析失败")?;
            let ratio: f64 = caps.get(2).unwrap().as_str().parse().map_err(|_| "解析失败")?;
            return Ok(ratio / base);
        }

        let re = regex::Regex::new(r"(\d+)\s*派\s*([0-9.]+)\s*元").map_err(|e| format!("正则表达式错误: {}", e))?;
        if let Some(caps) = re.captures(text) {
            let base: f64 = caps.get(1).unwrap().as_str().parse().map_err(|_| "解析失败")?;
            let amount: f64 = caps.get(2).unwrap().as_str().parse().map_err(|_| "解析失败")?;
            return Ok(amount / base);
        }

        Err(format!("无法解析比例: {}，支持格式如 10送5、10转3、10派3元", text))
    }
}
```

- [ ] **Step 2: 在 main.rs 的类型导出中添加 CorporateAction 类型**

在 `main.rs` 的 specta 类型导出部分（约第 68 行 `ts += &typ::<TradeSetOperation>(&conf);` 之后）添加：

```rust
ts += &typ::<CorporateAction>(&conf);
```

在 `use db::models::*;` 之后确保 `CorporateAction` 和 `CorporateActionType` 被导入（`use *` 已覆盖，无需额外操作）。

- [ ] **Step 3: 验证编译**

运行: `cd src-tauri && cargo check`
预期: 编译通过

---

### Task 3: 公司行为服务层（核心计算逻辑）

**Files:**
- Create: `src-tauri/src/services/corporate_action_service.rs`
- Modify: `src-tauri/src/services/mod.rs`

- [ ] **Step 1: 创建服务文件**

```rust
use crate::db::get_db_pool;
use crate::db::models::{CorporateAction, CorporateActionType, CreateCorporateActionDto, TradeSet};
use crate::utils::error::{AppError, Result};
use chrono::Local;
use sqlx::{SqlitePool, SqliteConnection};

pub struct CorporateActionService;

impl CorporateActionService {
    /// 添加公司行为并重算持仓成本（事务）
    pub async fn add_action_and_adjust_position(dto: CreateCorporateActionDto) -> Result<CorporateAction> {
        dto.validate()?;
        let ratio_number = dto.parse_ratio()?;

        let pool = get_db_pool()?;

        // 验证 trade_set 存在且未平仓
        let trade_set = sqlx::query_as::<_, TradeSet>(
            "SELECT * FROM trade_sets WHERE id = ?"
        )
        .bind(dto.trade_set_id)
        .fetch_one(pool)
        .await
        .map_err(|_| AppError::NotFound(format!("交易集 {} 不存在", dto.trade_set_id)))?;

        if trade_set.status.to_string() != "OPEN" {
            return Err(AppError::Validation("已平仓的持仓不允许录入公司行为".to_string()));
        }

        let mut tx = pool.begin().await?;

        // 插入公司行为记录
        let now = Local::now().to_rfc3339();
        let action_id = sqlx::query(
            r#"
            INSERT INTO corporate_actions (trade_set_id, action_date, action_type, ratio_text, ratio_number, note, created_at)
            VALUES (?, ?, ?, ?, ?, ?, ?)
            "#
        )
        .bind(dto.trade_set_id)
        .bind(&dto.action_date)
        .bind(&dto.action_type)
        .bind(&dto.ratio_text)
        .bind(ratio_number)
        .bind(&dto.note)
        .bind(&now)
        .execute(&mut *tx)
        .await?
        .last_insert_rowid();

        // 根据类型调整 avg_cost 和 current_quantity
        match dto.action_type {
            CorporateActionType::Bonus | CorporateActionType::Conversion => {
                // 送股/转增: new_qty = old_qty * (1 + ratio), new_cost = (old_cost * old_qty) / new_qty
                let new_quantity = trade_set.current_quantity * (1.0 + ratio_number);
                let new_avg_cost = if new_quantity > 0.0 {
                    (trade_set.avg_cost * trade_set.current_quantity) / new_quantity
                } else {
                    trade_set.avg_cost
                };

                sqlx::query(
                    "UPDATE trade_sets SET current_quantity = ?, avg_cost = ?, updated_at = ? WHERE id = ?"
                )
                .bind(new_quantity)
                .bind(new_avg_cost)
                .bind(&now)
                .bind(dto.trade_set_id)
                .execute(&mut *tx)
                .await?;
            }
            CorporateActionType::Dividend => {
                // 派息: new_cost = old_cost - ratio_number（每股派息金额）, 股份不变
                let new_avg_cost = trade_set.avg_cost - ratio_number;

                sqlx::query(
                    "UPDATE trade_sets SET avg_cost = ?, updated_at = ? WHERE id = ?"
                )
                .bind(new_avg_cost)
                .bind(&now)
                .bind(dto.trade_set_id)
                .execute(&mut *tx)
                .await?;
            }
        }

        tx.commit().await?;

        // 返回完整的公司行为记录
        let action = sqlx::query_as::<_, CorporateAction>(
            "SELECT * FROM corporate_actions WHERE id = ?"
        )
        .bind(action_id)
        .fetch_one(pool)
        .await?;

        Ok(action)
    }

    /// 删除公司行为并反向回退持仓成本（事务）
    pub async fn delete_action_and_revert(action_id: i64) -> Result<()> {
        let pool = get_db_pool()?;

        // 获取公司行为记录
        let action = sqlx::query_as::<_, CorporateAction>(
            "SELECT * FROM corporate_actions WHERE id = ?"
        )
        .bind(action_id)
        .fetch_one(pool)
        .await
        .map_err(|_| AppError::NotFound(format!("公司行为 {} 不存在", action_id)))?;

        let mut tx = pool.begin().await?;

        // 反向计算：撤销该行为的影响
        match action.action_type {
            CorporateActionType::Bonus | CorporateActionType::Conversion => {
                // 逆运算: old_qty = new_qty / (1 + ratio), old_cost = new_cost * new_qty / old_qty
                let old_quantity = action.ratio_number + 1.0;
                let trade_set = sqlx::query_as::<_, TradeSet>(
                    "SELECT * FROM trade_sets WHERE id = ?"
                )
                .bind(action.trade_set_id)
                .fetch_one(&mut *tx)
                .await?;

                let reverted_quantity = trade_set.current_quantity / old_quantity;
                let reverted_avg_cost = if reverted_quantity > 0.0 {
                    trade_set.avg_cost * trade_set.current_quantity / reverted_quantity
                } else {
                    trade_set.avg_cost
                };

                let now = Local::now().to_rfc3339();
                sqlx::query(
                    "UPDATE trade_sets SET current_quantity = ?, avg_cost = ?, updated_at = ? WHERE id = ?"
                )
                .bind(reverted_quantity)
                .bind(reverted_avg_cost)
                .bind(&now)
                .bind(action.trade_set_id)
                .execute(&mut *tx)
                .await?;
            }
            CorporateActionType::Dividend => {
                // 逆运算: old_cost = new_cost + ratio_number
                let trade_set = sqlx::query_as::<_, TradeSet>(
                    "SELECT * FROM trade_sets WHERE id = ?"
                )
                .bind(action.trade_set_id)
                .fetch_one(&mut *tx)
                .await?;

                let now = Local::now().to_rfc3339();
                sqlx::query(
                    "UPDATE trade_sets SET avg_cost = ?, updated_at = ? WHERE id = ?"
                )
                .bind(trade_set.avg_cost + action.ratio_number)
                .bind(&now)
                .bind(action.trade_set_id)
                .execute(&mut *tx)
                .await?;
            }
        }

        // 删除公司行为记录
        sqlx::query("DELETE FROM corporate_actions WHERE id = ?")
            .bind(action_id)
            .execute(&mut *tx)
            .await?;

        tx.commit().await?;

        Ok(())
    }

    /// 获取某交易集的所有公司行为记录
    pub async fn get_actions_by_trade_set(trade_set_id: i64) -> Result<Vec<CorporateAction>> {
        let pool = get_db_pool()?;

        let actions = sqlx::query_as::<_, CorporateAction>(
            "SELECT * FROM corporate_actions WHERE trade_set_id = ? ORDER BY action_date ASC"
        )
        .bind(trade_set_id)
        .fetch_all(pool)
        .await?;

        Ok(actions)
    }
}
```

- [ ] **Step 2: 在 services/mod.rs 中注册模块**

在 `src-tauri/src/services/mod.rs` 末尾添加：

```rust
pub mod corporate_action_service;
```

- [ ] **Step 3: 添加 regex 依赖**

`regex` crate 用于 ratio_text 解析。检查 `src-tauri/Cargo.toml` 中是否已有 `regex`，如果没有则添加：

```toml
regex = "1"
```

- [ ] **Step 4: 验证编译**

运行: `cd src-tauri && cargo check`
预期: 编译通过

---

### Task 4: Tauri 命令层

**Files:**
- Create: `src-tauri/src/commands/corporate_action.rs`
- Modify: `src-tauri/src/commands/mod.rs`
- Modify: `src-tauri/src/main.rs`

- [ ] **Step 1: 创建命令文件**

```rust
use crate::db::models::{CorporateAction, CreateCorporateActionDto};
use crate::services::corporate_action_service::CorporateActionService;
use crate::utils::error::Result;

#[tauri::command]
pub async fn add_corporate_action(dto: CreateCorporateActionDto) -> Result<CorporateAction> {
    CorporateActionService::add_action_and_adjust_position(dto).await
}

#[tauri::command]
pub async fn delete_corporate_action(id: i64) -> Result<()> {
    CorporateActionService::delete_action_and_revert(id).await
}

#[tauri::command]
pub async fn get_corporate_actions(trade_set_id: i64) -> Result<Vec<CorporateAction>> {
    CorporateActionService::get_actions_by_trade_set(trade_set_id).await
}
```

- [ ] **Step 2: 在 commands/mod.rs 中注册模块**

```rust
pub mod corporate_action;
```

- [ ] **Step 3: 在 main.rs 中注册命令到 invoke_handler**

在 `invoke_handler!` 宏中添加（放在 `commands::quote::delete_quote,` 之后）：

```rust
commands::corporate_action::add_corporate_action,
commands::corporate_action::delete_corporate_action,
commands::corporate_action::get_corporate_actions,
```

注意 Tauri 的 camelCase ↔ snake_case 自动转换：
- 前端调用时用 `{ tradeSetId }`（camelCase）
- 前端调用时用 `{ actionDate }`（camelCase）
- 前端调用时用 `{ actionType }`（camelCase）
- 前端调用时用 `{ ratioText }`（camelCase）

- [ ] **Step 4: 验证编译**

运行: `cd src-tauri && cargo check`
预期: 编译通过

---

### Task 5: 前端 API 封装

**Files:**
- Create: `src/api/corporateAction.ts`
- Modify: `src/api/index.ts`
- Modify: `src/types/index.ts`

- [ ] **Step 1: 创建 API 封装**

```typescript
import { callApi } from './client'
import type { CorporateAction, CreateCorporateActionDto } from '../types'

export const corporateActionApi = {
  /** 获取某交易集的所有公司行为记录 */
  getActions: (tradeSetId: number): Promise<CorporateAction[]> =>
    callApi('get_corporate_actions', { tradeSetId }),

  /** 添加公司行为 */
  addAction: (dto: CreateCorporateActionDto): Promise<CorporateAction> =>
    callApi('add_corporate_action', {
      tradeSetId: dto.trade_set_id,
      actionDate: dto.action_date,
      actionType: dto.action_type,
      ratioText: dto.ratio_text,
      note: dto.note,
    }),

  /** 删除公司行为（自动反向回退） */
  deleteAction: (id: number): Promise<void> =>
    callApi('delete_corporate_action', { id }),
}
```

- [ ] **Step 2: 在 src/api/index.ts 中导出**

在 `src/api/index.ts` 中添加：

```typescript
export * from './corporateAction'
```

- [ ] **Step 3: 在 src/types/index.ts 中添加类型**

在文件末尾添加：

```typescript
export interface CorporateAction {
  id: number
  trade_set_id: number
  action_date: string
  action_type: 'BONUS' | 'CONVERSION' | 'DIVIDEND'
  ratio_text: string
  ratio_number: number
  note?: string
  created_at: string
}

export interface CreateCorporateActionDto {
  trade_set_id: number
  action_date: string
  action_type: 'BONUS' | 'CONVERSION' | 'DIVIDEND'
  ratio_text: string
  note?: string
}
```

---

### Task 6: 持仓详情页展示公司行为历史 + 录入弹窗

**Files:**
- Modify: `src/pages/ClosedTradeDetail.tsx`

这是最复杂的一步。在持仓详情页面添加：
1. 「公司行为」卡片，展示历史记录
2. 「添加公司行为」按钮，弹出录入表单
3. 删除按钮（带确认弹窗）

- [ ] **Step 1: 更新 imports**

在 `ClosedTradeDetail.tsx` 顶部，将：

```typescript
import { tradeSetApi, tTradeApi } from '@/api'
```

改为：

```typescript
import { tradeSetApi, tTradeApi, corporateActionApi } from '@/api'
import type { TradeSet, TradeSetOperation, TradeCategory, TPairWithDetail, TradeSetPnl, CorporateAction } from '@/types'
```

- [ ] **Step 2: 添加 state**

在 `const [pnl, setPnl] = useState<TradeSetPnl | null>(null)` 之后添加：

```typescript
const [corporateActions, setCorporateActions] = useState<CorporateAction[]>([])
const [showCorporateActionModal, setShowCorporateActionModal] = useState(false)
```

- [ ] **Step 3: 在 loadDetail 中加载公司行为数据**

将 `loadDetail` 函数中的 `Promise.all` 替换为：

```typescript
      const [setResult, pairs, pnlResult, caResult] = await Promise.all([
        tradeSetApi.getTradeSetById(parsedId),
        tTradeApi.getTTradePairsBySet(parsedId),
        tradeSetApi.calculatePnl(parsedId),
        corporateActionApi.getActions(parsedId),
      ])

      setTradeSet(setResult[0])
      setOperations(setResult[1])
      setTPairs(pairs)
      setPnl(pnlResult)
      setCorporateActions(caResult)
```

- [ ] **Step 4: 添加公司行为录入和删除 handler**

在组件函数内、return 之前添加：

```typescript
  const handleAddCorporateAction = async (values: any) => {
    if (!tradeSet) return
    try {
      await corporateActionApi.addAction({
        trade_set_id: tradeSet.id,
        action_date: values.actionDate.format('YYYY-MM-DD'),
        action_type: values.actionType,
        ratio_text: values.ratioText,
        note: values.note,
      })
      message.success('公司行为已录入，持仓成本已自动调整')
      setShowCorporateActionModal(false)
      loadDetail()
    } catch (e: any) {
      message.error(`录入失败: ${e?.toString() || '未知错误'}`)
    }
  }

  const handleDeleteCorporateAction = async (id: number) => {
    Modal.confirm({
      title: '确认删除',
      content: '删除后将自动反向回退持仓成本，确认删除？',
      okText: '确认删除',
      okType: 'danger',
      cancelText: '取消',
      onOk: async () => {
        try {
          await corporateActionApi.deleteAction(id)
          message.success('已删除并回退成本')
          loadDetail()
        } catch (e: any) {
          message.error(`删除失败: ${e?.toString() || '未知错误'}`)
        }
      },
    })
  }
```

- [ ] **Step 5: 添加公司行为历史展示卡片**

在「底仓明细」Card 之后（return 中的倒数第二个 `</div>` 之前）添加：

```typescript
      {/* 公司行为记录 */}
      <Card
        title="公司行为（分红送股）"
        extra={
          !isClosed && (
            <Button type="primary" size="small" onClick={() => setShowCorporateActionModal(true)}>
              添加公司行为
            </Button>
          )
        }
        style={{ marginBottom: 24 }}
      >
        {corporateActions.length === 0 ? (
          <Typography.Text type="secondary">暂无公司行为记录</Typography.Text>
        ) : (
          <Table
            columns={[
              {
                title: '日期',
                dataIndex: 'action_date',
                key: 'action_date',
                width: 120,
              },
              {
                title: '类型',
                dataIndex: 'action_type',
                key: 'action_type',
                width: 100,
                render: (type: string) => {
                  const config: Record<string, { color: string; label: string }> = {
                    BONUS: { color: 'orange', label: '送股' },
                    CONVERSION: { color: 'cyan', label: '转增' },
                    DIVIDEND: { color: 'red', label: '派息' },
                  }
                  const c = config[type] || { color: 'default', label: type }
                  return <Tag color={c.color}>{c.label}</Tag>
                },
              },
              {
                title: '比例',
                dataIndex: 'ratio_text',
                key: 'ratio_text',
                width: 120,
              },
              {
                title: '调整后每股变化',
                key: 'ratio_number',
                width: 140,
                render: (_: any, record: CorporateAction) => {
                  if (record.action_type === 'DIVIDEND') {
                    return `每股派息 ${(record.ratio_number).toFixed(4)} 元`
                  }
                  return `每股送 ${(record.ratio_number).toFixed(4)} 股`
                },
              },
              {
                title: '备注',
                dataIndex: 'note',
                key: 'note',
                ellipsis: true,
              },
              {
                title: '操作',
                key: 'action',
                width: 80,
                render: (_: any, record: CorporateAction) => (
                  <Button
                    type="link"
                    danger
                    size="small"
                    onClick={() => handleDeleteCorporateAction(record.id)}
                  >
                    删除
                  </Button>
                ),
              },
            ]}
            dataSource={corporateActions}
            rowKey="id"
            pagination={false}
            size="small"
          />
        )}
      </Card>
```

- [ ] **Step 6: 添加录入弹窗 Modal**

在上述 Card 之后、最外层 `</div>` 之前添加：

```typescript
      {/* 公司行为录入弹窗 */}
      <Modal
        title="添加公司行为（分红送股）"
        open={showCorporateActionModal}
        onCancel={() => setShowCorporateActionModal(false)}
        onOk={() => {
          form.submit()
        }}
        okText="录入并自动调整成本"
        width={500}
      >
        <Form
          form={Form.useForm()[0]}
          layout="vertical"
          onFinish={handleAddCorporateAction}
        >
          <Form.Item
            name="actionType"
            label="行为类型"
            rules={[{ required: true, message: '请选择类型' }]}
          >
            <Select>
              <Select.Option value="BONUS">送股</Select.Option>
              <Select.Option value="CONVERSION">转增</Select.Option>
              <Select.Option value="DIVIDEND">派息（现金分红）</Select.Option>
            </Select>
          </Form.Item>
          <Form.Item
            name="actionDate"
            label="除权除息日"
            rules={[{ required: true, message: '请选择日期' }]}
          >
            <DatePicker style={{ width: '100%' }} />
          </Form.Item>
          <Form.Item
            name="ratioText"
            label="比例描述"
            rules={[{ required: true, message: '请输入比例' }]}
            help='格式如: 10送5、10转3、10派3元'
          >
            <Input placeholder="例如: 10送5" />
          </Form.Item>
          <Form.Item
            name="note"
            label="备注"
          >
            <Input.TextArea rows={2} placeholder="可选备注信息" />
          </Form.Item>
        </Form>
      </Modal>
```

- [ ] **Step 7: 在 imports 中引入 Form, Select, DatePicker, Modal**

将 `ClosedTradeDetail.tsx` 的 antd imports 从：

```typescript
import { Card, Descriptions, Typography, Space, Button, Tag, Table, Alert, message } from 'antd'
```

改为：

```typescript
import { Card, Descriptions, Typography, Space, Button, Tag, Table, Alert, message, Modal, Form, Select, DatePicker, Input } from 'antd'
```

- [ ] **Step 8: 验证前端编译**

运行: `npx tsc --noEmit`
预期: 类型检查通过

---

### Task 7: 端到端测试 + 提交

- [ ] **Step 1: 启动开发服务器**

运行: `npm run tauri dev`
预期: 应用启动无编译错误

- [ ] **Step 2: 手动测试流程**

1. 打开应用，进入持仓列表 → 点击某只持仓查看详情
2. 确认显示「公司行为（分红送股）」卡片，暂无记录
3. 点击「添加公司行为」，弹窗出现
4. 选择「送股」，输入日期 `2024-06-15`，比例 `10送5`，提交
5. 确认：弹窗关闭、提示成功、卡片显示新记录、avg_cost 降低、quantity 增加
6. 再添加一条「派息」记录，比例 `10派3元`
7. 确认 avg_cost 进一步降低
8. 点击某条记录的「删除」，确认弹窗出现
9. 确认删除，确认 avg_cost 和 quantity 回退到之前的状态
10. 尝试给已平仓的持仓添加公司行为，应提示不允许

- [ ] **Step 3: 提交**

```bash
git add -A
git commit -m "$(cat <<'EOF'
feat: 添加公司行为调整功能（分红送股自动成本调整）

新增 corporate_actions 表，支持送股/转增/派息三种公司行为。
录入后自动调整持仓 avg_cost 和 current_quantity，删除后自动回退。
前端在持仓详情页展示历史记录并提供录入弹窗。

Co-Authored-By: Claude Opus 4.7 <noreply@anthropic.com>
EOF
)"
```

---

## Spec 自检

1. **覆盖率**：
   - ✅ corporate_actions 数据库表
   - ✅ Rust 模型 + DTO + 验证 + ratio 解析
   - ✅ 服务层：添加+调整成本、删除+回退、查询
   - ✅ Tauri 命令注册
   - ✅ 前端 API 封装
   - ✅ TypeScript 类型
   - ✅ 持仓详情页展示 + 录入弹窗 + 删除确认
   - ✅ 已平仓不允许录入

2. **占位符扫描**：无 TBD/TODO，所有代码块完整。

3. **类型一致性**：
   - `CorporateActionType` 使用 `BONUS`/`CONVERSION`/`DIVIDEND` 枚举值，前后端一致
   - `CreateCorporateActionDto` 的字段名在 Rust 用 snake_case，前端用 camelCase（Tauri 自动转换）
   - `CorporateAction` 的 `ratio_number: f64` / `f64` 类型一致

4. **范围检查**：仅聚焦送股/转增+派息，不包含配股等其他公司行为，符合 spec。

# 公司行为调整设计（送股/转增 + 派息）

## 背景

持仓股票进行分红送股后，股价出现除权暴跌，导致 P&L 计算不准确。当前系统无任何公司行为处理机制。

**方案选择**：直接调整持仓的 avg_cost 和 current_quantity，保持实际市场价展示不变。

## 数据模型

新增 `corporate_actions` 表：

```sql
CREATE TABLE corporate_actions (
    id INTEGER PRIMARY KEY,
    trade_set_id INTEGER NOT NULL REFERENCES trade_sets(id),
    action_date TEXT NOT NULL,
    action_type TEXT NOT NULL,    -- 'BONUS'(送股) | 'CONVERSION'(转增) | 'DIVIDEND'(派息)
    ratio_text TEXT NOT NULL,      -- 用户输入格式: "10送5", "10派3元", "10转3"
    ratio_number REAL NOT NULL,    -- 计算用数值: 送股0.5, 转增0.3, 派息每股0.3元
    note TEXT,
    created_at TEXT DEFAULT CURRENT_TIMESTAMP
);
```

- 不修改 trades 表原始记录
- 所有调整通过 corporate_actions 驱动，按 action_date 排序依次应用

## 核心计算

**送股/转增**（合并处理）：
```
new_quantity = old_quantity * (1 + ratio_number)
new_avg_cost = (old_avg_cost * old_quantity) / new_quantity
```

**派息**：
```
dividend_per_share = ratio_number
new_avg_cost = old_avg_cost - dividend_per_share
-- 股份不变
```

**反向计算（删除时）**：
- 送股/转增逆运算：`old_quantity = new_quantity / (1 + ratio)`，`old_avg_cost = new_avg_cost * new_quantity / old_quantity`
- 派息逆运算：`old_avg_cost = new_avg_cost + dividend_per_share`

## 用户流程

1. 持仓列表/详情页新增「公司行为」按钮
2. 弹窗录入：类型（送股/转增/派息）、除权日期、比例文本（"10送5"）、备注
3. 前端解析 ratio_text → ratio_number：
   - "X送Y" → ratio = Y/X
   - "X转Y" → ratio = Y/X
   - "X派Y元" → ratio = Y/X（每股金额）
4. 提交后后端立即重算 avg_cost 和 current_quantity
5. 持仓详情页展示公司行为历史，支持删除（反向回退）

## 架构

```
前端 UI (弹窗) → src/api/corporateAction.ts
                  ↓
              Tauri 命令 (commands/corporate_action.rs)
                  ↓
              Service 层 (services/corporate_action_service.rs)
                  ↓
              DB (corporate_actions 表 + trade_sets 更新)
```

## 涉及文件

### 后端
- `src-tauri/db/models.rs` — 新增 CorporateAction 结构体
- `src-tauri/services/corporate_action_service.rs` — 核心计算逻辑，事务管理
- `src-tauri/commands/corporate_action.rs` — add, delete, list_by_trade_set
- `src-tauri/main.rs` — 注册命令

### 前端
- `src/api/corporateAction.ts` — API 封装
- `src/types/index.ts` — 新增 TypeScript 类型
- `src/pages/PositionList.tsx` — 新增公司行为入口
- `src/pages/ClosedTradeDetail.tsx` — 持仓详情页展示历史记录
- 新增弹窗组件：录入表单

## 边界情况

- 同一持仓多个公司行为按 action_date 顺序应用
- 删除后反向回退，恢复原始状态
- 已平仓持仓不允许录入公司行为
- 派息后 avg_cost < 0 时需警告（极端情况：累计分红超过成本）

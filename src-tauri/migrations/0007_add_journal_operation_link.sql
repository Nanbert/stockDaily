-- Migration: 0007_add_journal_operation_link
-- 为交易日志添加关联完整交易操作的功能
-- 支持：关联整个交易、关联具体操作（建仓/加仓/做T/平仓）

-- 新增 operation_id 字段，用于关联 trade_set_operations
ALTER TABLE trade_journals ADD COLUMN operation_id INTEGER;

-- 为新字段创建索引
CREATE INDEX IF NOT EXISTS idx_trade_journals_operation_id
ON trade_journals(operation_id);

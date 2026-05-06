-- Migration: 0003_add_current_price_to_trade_sets
-- 给 trade_sets 表添加 current_price 字段，消除 positions 表的数据冗余

-- 1. 给 trade_sets 添加当前价格字段
ALTER TABLE trade_sets ADD COLUMN current_price REAL;

-- 2. 将 positions 表中的 current_price 数据迁移到 trade_sets 表
UPDATE trade_sets
SET current_price = (
    SELECT current_price
    FROM positions
    WHERE positions.stock_code = trade_sets.stock_code
)
WHERE status = 'OPEN';

-- 注意：positions 表暂时保留作为备份，未来可以删除

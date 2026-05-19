-- 删除 current_price 列，改用内存价格缓存
ALTER TABLE trade_sets DROP COLUMN current_price;
ALTER TABLE positions DROP COLUMN current_price;

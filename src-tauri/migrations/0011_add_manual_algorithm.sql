-- 添加手动信号算法，用于用户手动添加的信号
INSERT OR IGNORE INTO indicator_algorithms (id, name, description, display_order) VALUES
('MANUAL', '手动信号', '用户手动添加的信号或盘口研判', 0);

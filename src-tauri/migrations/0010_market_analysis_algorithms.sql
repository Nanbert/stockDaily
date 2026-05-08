-- 注册4个盘口分析算法
INSERT OR IGNORE INTO indicator_algorithms (id, name, description, display_order) VALUES
('volume_ratio', '量比', '成交量比率分析', 10),
('turnover_rate', '换手率', '换手率分析', 11),
('chip_peak', '筹码峰', '筹码峰形态分析', 12),
('inner_outer_plate', '内外盘', '内外盘对比分析', 13);

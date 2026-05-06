-- Migration: 0004_add_fee_config
-- 添加交易费率配置表

CREATE TABLE IF NOT EXISTS system_config (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    config_key TEXT NOT NULL UNIQUE,
    config_value TEXT NOT NULL,
    config_type TEXT NOT NULL DEFAULT 'string',
    description TEXT,
    updated_at TEXT DEFAULT CURRENT_TIMESTAMP
);

-- 插入默认费率配置
INSERT INTO system_config (config_key, config_value, config_type, description) VALUES
('commission_rate', '0.0003', 'number', '佣金费率（默认0.03%）'),
('stamp_tax_rate', '0.0005', 'number', '印花税税率（默认0.05%，仅卖出）'),
('transfer_fee_rate', '0.00001', 'number', '过户费费率（默认0.001%）'),
('min_commission', '5.0', 'number', '最低佣金（默认5元）');

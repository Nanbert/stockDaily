-- Migration: 0008_technical_indicators
-- Created at: 2026-05-06
-- 可扩展技术指标框架：算法元数据表 + 信号明细表

-- 1. 技术指标算法元数据表
CREATE TABLE IF NOT EXISTS indicator_algorithms (
    id VARCHAR(32) PRIMARY KEY,          -- 算法唯一标识: "macd", "rsi", "kdj", "boll"
    name VARCHAR(50) NOT NULL,            -- 显示名称
    description TEXT,                      -- 算法描述
    default_params TEXT,                   -- 默认参数 JSON
    is_enabled BOOLEAN DEFAULT 1,          -- 是否启用
    display_order INTEGER DEFAULT 0,       -- 显示顺序
    created_at TEXT DEFAULT CURRENT_TIMESTAMP
);

-- 插入初始算法数据
INSERT OR IGNORE INTO indicator_algorithms (id, name, description, default_params, display_order) VALUES
('macd', 'MACD', '指数平滑异同移动平均线', '{"fast_period":12,"slow_period":26,"signal_period":9}', 1),
('rsi', 'RSI', '相对强弱指数', '{"period":14,"oversold":30,"overbought":70}', 2),
('kdj', 'KDJ', '随机指标', '{"n":9,"m1":3,"m2":3,"oversold":20,"overbought":80}', 3);

-- 2. 技术指标信号明细表
CREATE TABLE IF NOT EXISTS trade_set_indicator_signals (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    trade_set_id INTEGER NOT NULL,
    algorithm_id VARCHAR(32) NOT NULL,     -- 算法ID（关联上面的表）
    signal_date TEXT NOT NULL,
    signal_type TEXT NOT NULL CHECK(signal_type IN ('POSITIVE', 'NEGATIVE', 'NEUTRAL')),
    signal_name TEXT NOT NULL,              -- "金叉", "死叉", "超买", "超卖" 等
    signal_tag TEXT NOT NULL,               -- 算法内唯一标记："golden_cross", "death_cross"
    indicator_value TEXT,                   -- JSON 格式，灵活存储各算法数据
    description TEXT,
    created_at TEXT DEFAULT CURRENT_TIMESTAMP,

    FOREIGN KEY (trade_set_id) REFERENCES trade_sets(id) ON DELETE CASCADE,
    FOREIGN KEY (algorithm_id) REFERENCES indicator_algorithms(id),
    UNIQUE(trade_set_id, algorithm_id, signal_date, signal_tag)
);

CREATE INDEX IF NOT EXISTS idx_indicator_signals_trade_set ON trade_set_indicator_signals(trade_set_id);
CREATE INDEX IF NOT EXISTS idx_indicator_signals_algorithm ON trade_set_indicator_signals(algorithm_id);

-- 3. 完整交易表新增 JSON 统计字段
ALTER TABLE trade_sets ADD COLUMN indicator_stats TEXT;  -- JSON 格式存储所有算法统计结果

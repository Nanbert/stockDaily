-- Migration: 0006_stop_loss_history
-- 新增止损算法元数据表和历史记录表，支持算法对比和有效性评估

-- 1. 止损算法元数据表（静态配置，所有支持的算法列表）
CREATE TABLE IF NOT EXISTS stop_loss_algorithms (
    id VARCHAR(32) PRIMARY KEY,          -- 算法唯一标识: 'safety_zone', 'atr', 'moving_average'
    name VARCHAR(50) NOT NULL,            -- 显示名称
    description TEXT,                      -- 算法说明
    default_params TEXT,                   -- 默认参数JSON
    is_enabled BOOLEAN DEFAULT 1,          -- 是否启用
    display_order INTEGER DEFAULT 0,       -- 显示顺序
    created_at TEXT DEFAULT CURRENT_TIMESTAMP
);

-- 插入初始算法数据
INSERT OR IGNORE INTO stop_loss_algorithms (id, name, description, default_params, display_order) VALUES
('safety_zone', '安全地带止损', '来自《走进我的交易室》，基于下穿统计的动态止损算法，避免被正常波动洗出局', '{"lookback_period":10,"multiplier":2.0,"keep_days":3}', 1),
('atr', 'ATR止损', '基于平均真实波幅(ATR)的止损算法，止损距离随波动率自动调整', '{"lookback_period":14,"multiplier":2.0,"keep_days":3}', 2),
('moving_average', '均线止损', '基于移动平均线的跟踪止损，价格跌破均线时触发', '{"lookback_period":20,"multiplier":0.97,"keep_days":1}', 3);

-- 2. 止损历史记录表（核心表，存储每天每个算法的计算结果）
CREATE TABLE IF NOT EXISTS stop_loss_history (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    stock_code VARCHAR(20) NOT NULL,       -- 股票代码
    algorithm_id VARCHAR(32) NOT NULL,     -- 算法ID，关联 stop_loss_algorithms
    calc_date TEXT NOT NULL,                -- 计算日期 (YYYY-MM-DD)
    current_price REAL NOT NULL,            -- 当日收盘价
    stop_loss_price REAL NOT NULL,          -- 止损价
    is_triggered BOOLEAN DEFAULT 0,         -- 当日收盘价是否触发止损
    params TEXT,                             -- 计算时使用的参数JSON
    created_at TEXT DEFAULT CURRENT_TIMESTAMP,

    -- 外键约束
    FOREIGN KEY (algorithm_id) REFERENCES stop_loss_algorithms(id),

    -- 唯一约束：一只股票、一个算法、同一天只能有一条记录
    UNIQUE (stock_code, algorithm_id, calc_date)
);

-- 索引优化查询
CREATE INDEX IF NOT EXISTS idx_stop_loss_history_stock ON stop_loss_history(stock_code);
CREATE INDEX IF NOT EXISTS idx_stop_loss_history_algorithm ON stop_loss_history(algorithm_id);
CREATE INDEX IF NOT EXISTS idx_stop_loss_history_date ON stop_loss_history(calc_date);

-- 3. 算法有效性评估表（预计算的统计结果，用于快速展示）
CREATE TABLE IF NOT EXISTS stop_loss_evaluation (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    algorithm_id VARCHAR(32) NOT NULL,
    stock_code VARCHAR(20) NOT NULL,
    period_start TEXT NOT NULL,             -- 评估周期开始
    period_end TEXT NOT NULL,               -- 评估周期结束
    total_triggers INTEGER DEFAULT 0,        -- 总触发次数
    false_signals INTEGER DEFAULT 0,         -- 假信号次数（触发后3天内价格回升）
    false_signal_rate REAL DEFAULT 0,        -- 假信号率
    avg_stop_distance REAL DEFAULT 0,        -- 平均止损距离(%)
    total_return REAL DEFAULT 0,             -- 模拟执行的总收益率(%)
    max_drawdown REAL DEFAULT 0,             -- 最大回撤(%)
    hold_days_avg REAL DEFAULT 0,            -- 平均持仓天数
    created_at TEXT DEFAULT CURRENT_TIMESTAMP,

    UNIQUE (algorithm_id, stock_code, period_start, period_end)
);

CREATE INDEX IF NOT EXISTS idx_evaluation_algorithm ON stop_loss_evaluation(algorithm_id);
CREATE INDEX IF NOT EXISTS idx_evaluation_stock ON stop_loss_evaluation(stock_code);

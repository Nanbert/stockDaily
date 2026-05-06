-- Migration: 0002_trade_sets_simple
-- 简化设计：统一用trade_sets表管理进行中和已完成的完整交易

-- 1. 为trades表添加完整交易关联字段
ALTER TABLE trades ADD COLUMN trade_set_id INTEGER;  -- 所属完整交易ID
ALTER TABLE trades ADD COLUMN trade_category TEXT CHECK(trade_category IN ('INIT', 'ADD', 'REDUCE', 'T_BUY', 'T_SELL', 'CLOSE'));
ALTER TABLE trades ADD COLUMN paired_quantity REAL NOT NULL DEFAULT 0;
ALTER TABLE trades ADD COLUMN unpaired_quantity REAL NOT NULL DEFAULT 0;

CREATE INDEX IF NOT EXISTS idx_trades_trade_set ON trades(trade_set_id);

-- 2. 为t_trade_pairs表添加完整交易关联字段
ALTER TABLE t_trade_pairs ADD COLUMN trade_set_id INTEGER;

CREATE INDEX IF NOT EXISTS idx_t_pairs_trade_set ON t_trade_pairs(trade_set_id);

-- 3. 完整交易表（统一管理进行中和已完成）
CREATE TABLE IF NOT EXISTS trade_sets (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    stock_code TEXT NOT NULL,
    stock_name TEXT NOT NULL,
    start_date TEXT NOT NULL,              -- 建仓日期
    end_date TEXT,                          -- 平仓日期（NULL表示进行中）
    status TEXT NOT NULL DEFAULT 'OPEN' CHECK(status IN ('OPEN', 'CLOSED')),
    current_quantity REAL NOT NULL DEFAULT 0,       -- 当前持仓数量
    avg_cost REAL NOT NULL DEFAULT 0,               -- 平均成本
    total_buy_quantity REAL NOT NULL DEFAULT 0,     -- 总买入股数
    total_sell_quantity REAL NOT NULL DEFAULT 0,    -- 总卖出股数
    total_buy_amount REAL NOT NULL DEFAULT 0,       -- 总买入金额
    total_sell_amount REAL NOT NULL DEFAULT 0,      -- 总卖出金额
    total_commission REAL NOT NULL DEFAULT 0,       -- 总手续费
    total_stamp_tax REAL NOT NULL DEFAULT 0,        -- 总印花税
    total_transfer_fee REAL NOT NULL DEFAULT 0,     -- 总过户费
    net_profit REAL NOT NULL DEFAULT 0,             -- 净盈亏
    profit_rate REAL NOT NULL DEFAULT 0,            -- 收益率
    total_t_pnl REAL NOT NULL DEFAULT 0,            -- 做T总盈亏
    t_count INTEGER NOT NULL DEFAULT 0,              -- 做T次数
    t_success_count INTEGER NOT NULL DEFAULT 0,      -- 做T盈利次数
    buy_count INTEGER NOT NULL DEFAULT 0,            -- 买入次数
    sell_count INTEGER NOT NULL DEFAULT 0,           -- 卖出次数
    hold_days INTEGER NOT NULL DEFAULT 0,            -- 持仓天数（平仓时计算）
    notes TEXT,
    created_at TEXT DEFAULT CURRENT_TIMESTAMP,
    updated_at TEXT DEFAULT CURRENT_TIMESTAMP,
    closed_at TEXT
);

CREATE INDEX IF NOT EXISTS idx_trade_sets_stock ON trade_sets(stock_code);
CREATE INDEX IF NOT EXISTS idx_trade_sets_status ON trade_sets(status);
CREATE INDEX IF NOT EXISTS idx_trade_sets_start ON trade_sets(start_date);

-- 4. 完整交易操作明细表
CREATE TABLE IF NOT EXISTS trade_set_operations (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    trade_set_id INTEGER NOT NULL,
    original_trade_id INTEGER NOT NULL,
    trade_type TEXT NOT NULL CHECK(trade_type IN ('BUY', 'SELL')),
    trade_category TEXT NOT NULL CHECK(trade_category IN ('INIT', 'ADD', 'REDUCE', 'T_BUY', 'T_SELL', 'CLOSE')),
    trade_date TEXT NOT NULL,
    quantity REAL NOT NULL,
    price REAL NOT NULL,
    amount REAL NOT NULL,
    commission REAL NOT NULL DEFAULT 0,
    stamp_tax REAL NOT NULL DEFAULT 0,
    transfer_fee REAL NOT NULL DEFAULT 0,
    t_pnl REAL,
    t_pair_id INTEGER,
    created_at TEXT DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_operations_trade_set ON trade_set_operations(trade_set_id);
CREATE INDEX IF NOT EXISTS idx_operations_original ON trade_set_operations(original_trade_id);

-- Migration: 0005_add_trade_journals
-- 添加交易日志表，用于记录交易想法、反思和复盘

CREATE TABLE IF NOT EXISTS trade_journals (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    title TEXT NOT NULL,
    content TEXT NOT NULL,
    stock_code TEXT,
    stock_name TEXT,
    trade_id INTEGER,
    trade_set_id INTEGER,
    journal_type TEXT NOT NULL DEFAULT 'GENERAL',  -- 日志类型: BUY_ANALYSIS, HOLD_OBSERVATION, SELL_REFLECTION, DAILY_REVIEW, GENERAL
    tags TEXT,  -- 逗号分隔的标签
    emotion_score INTEGER,  -- 情绪评分: 1-10
    execution_score INTEGER,  -- 执行符合度: 1-10
    action_items TEXT,  -- 后续行动项
    journal_date TEXT NOT NULL,  -- 日志日期
    created_at TEXT DEFAULT CURRENT_TIMESTAMP,
    updated_at TEXT DEFAULT CURRENT_TIMESTAMP
);

-- 创建索引
CREATE INDEX IF NOT EXISTS idx_trade_journals_stock_code ON trade_journals(stock_code);
CREATE INDEX IF NOT EXISTS idx_trade_journals_trade_id ON trade_journals(trade_id);
CREATE INDEX IF NOT EXISTS idx_trade_journals_trade_set_id ON trade_journals(trade_set_id);
CREATE INDEX IF NOT EXISTS idx_trade_journals_journal_date ON trade_journals(journal_date);
CREATE INDEX IF NOT EXISTS idx_trade_journals_journal_type ON trade_journals(journal_type);

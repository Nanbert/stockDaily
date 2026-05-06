-- Migration: 0001_initial_setup
-- Created at: 2026-04-30

-- Trades table
CREATE TABLE IF NOT EXISTS trades (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    stock_code TEXT NOT NULL,
    stock_name TEXT NOT NULL,
    trade_type TEXT NOT NULL CHECK(trade_type IN ('BUY', 'SELL')),
    trade_date TEXT NOT NULL,
    quantity REAL NOT NULL,
    price REAL NOT NULL,
    amount REAL NOT NULL,
    commission REAL DEFAULT 0.0,
    stamp_tax REAL DEFAULT 0.0,
    transfer_fee REAL DEFAULT 0.0,
    net_amount REAL NOT NULL,
    realized_pnl REAL DEFAULT 0.0,
    is_t_trade BOOLEAN DEFAULT 0,
    t_pair_id INTEGER,
    notes TEXT,
    created_at TEXT DEFAULT CURRENT_TIMESTAMP,
    updated_at TEXT DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_trades_date ON trades(trade_date);
CREATE INDEX IF NOT EXISTS idx_trades_stock_code ON trades(stock_code);

-- Positions table
CREATE TABLE IF NOT EXISTS positions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    stock_code TEXT NOT NULL UNIQUE,
    stock_name TEXT NOT NULL,
    quantity REAL NOT NULL DEFAULT 0,
    avg_cost REAL NOT NULL DEFAULT 0,
    total_investment REAL NOT NULL DEFAULT 0,
    total_realized_pnl REAL NOT NULL DEFAULT 0,
    total_t_pnl REAL DEFAULT 0,
    t_count INTEGER DEFAULT 0,
    t_success_count INTEGER DEFAULT 0,
    current_price REAL,
    first_buy_date TEXT,
    last_trade_date TEXT,
    created_at TEXT DEFAULT CURRENT_TIMESTAMP,
    updated_at TEXT DEFAULT CURRENT_TIMESTAMP
);

-- T-Trade pairs table
CREATE TABLE IF NOT EXISTS t_trade_pairs (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    stock_code TEXT NOT NULL,
    t_date TEXT NOT NULL,
    buy_trade_id INTEGER NOT NULL,
    sell_trade_id INTEGER NOT NULL,
    t_quantity REAL NOT NULL,
    t_pnl REAL NOT NULL,
    t_cost REAL NOT NULL,
    notes TEXT,
    created_at TEXT DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_t_pairs_date ON t_trade_pairs(t_date);
CREATE INDEX IF NOT EXISTS idx_t_pairs_stock ON t_trade_pairs(stock_code);

-- Stock signals table
CREATE TABLE IF NOT EXISTS stock_signals (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    stock_code TEXT NOT NULL,
    signal_date TEXT NOT NULL,
    signal_category TEXT NOT NULL,
    signal_type TEXT NOT NULL CHECK(signal_type IN ('POSITIVE', 'NEGATIVE', 'NEUTRAL')),
    signal_name TEXT NOT NULL,
    importance INTEGER CHECK(importance BETWEEN 1 AND 5),
    old_value TEXT,
    new_value TEXT,
    description TEXT,
    risk_score REAL DEFAULT 0.0,
    is_auto_detected BOOLEAN DEFAULT 0,
    created_at TEXT DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_signals_date ON stock_signals(signal_date);
CREATE INDEX IF NOT EXISTS idx_signals_stock ON stock_signals(stock_code);

-- Risk alerts table
CREATE TABLE IF NOT EXISTS risk_alerts (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    stock_code TEXT NOT NULL,
    alert_date TEXT NOT NULL,
    cumulative_risk REAL NOT NULL,
    risk_level TEXT NOT NULL CHECK(risk_level IN ('LOW', 'MEDIUM', 'HIGH', 'CRITICAL')),
    positive_count INTEGER DEFAULT 0,
    negative_count INTEGER DEFAULT 0,
    alert_message TEXT,
    is_acknowledged BOOLEAN DEFAULT 0,
    created_at TEXT DEFAULT CURRENT_TIMESTAMP,
    UNIQUE(stock_code, alert_date)
);

-- Stock profile/cards table
CREATE TABLE IF NOT EXISTS stock_profile (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    stock_code TEXT NOT NULL UNIQUE,
    stock_name TEXT NOT NULL,
    industry TEXT,
    market_type TEXT,
    pe_ttm REAL,
    pe_static REAL,
    pb REAL,
    ps_ttm REAL,
    pcf_ttm REAL,
    roe REAL,
    roa REAL,
    gross_margin REAL,
    net_margin REAL,
    revenue_growth REAL,
    profit_growth REAL,
    dividend_yield REAL,
    total_market_cap REAL,
    circulating_market_cap REAL,
    card_rarity TEXT DEFAULT 'COMMON',
    tags TEXT,
    notes TEXT,
    created_at TEXT DEFAULT CURRENT_TIMESTAMP,
    updated_at TEXT DEFAULT CURRENT_TIMESTAMP
);

-- Account snapshots table
CREATE TABLE IF NOT EXISTS account_snapshots (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    snapshot_date TEXT NOT NULL UNIQUE,
    total_equity REAL NOT NULL,
    total_invested REAL NOT NULL,
    cash_balance REAL NOT NULL,
    market_value REAL NOT NULL,
    realized_pnl REAL NOT NULL,
    unrealized_pnl REAL NOT NULL,
    created_at TEXT DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_snapshots_date ON account_snapshots(snapshot_date);

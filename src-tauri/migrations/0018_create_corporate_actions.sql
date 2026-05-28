-- 0018_create_corporate_actions.sql
-- 公司行为记录表（送股、转增、派息）

CREATE TABLE corporate_actions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    trade_set_id INTEGER NOT NULL REFERENCES trade_sets(id),
    action_date TEXT NOT NULL,
    action_type TEXT NOT NULL,
    ratio_text TEXT NOT NULL,
    ratio_number REAL NOT NULL,
    note TEXT,
    created_at TEXT DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX idx_corporate_actions_trade_set_id ON corporate_actions(trade_set_id);
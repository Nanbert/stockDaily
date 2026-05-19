-- 创建 quotes 表（T仔智慧罐子）
CREATE TABLE IF NOT EXISTS quotes (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    content TEXT NOT NULL,
    is_active INTEGER NOT NULL DEFAULT 1,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

-- 预置默认 quote
INSERT INTO quotes (content) VALUES
    ('永远不要预测走势'),
    ('截断亏损，让利润奔跑'),
    ('市场永远是对的，错的只有你自己'),
    ('别人贪婪我恐惧，别人恐惧我贪婪'),
    ('耐心是投资者最好的朋友');

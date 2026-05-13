-- Migration: 0013_game_system
-- Created at: 2026-05-12
-- 描述: 持股农场游戏化系统 - 投资树、T仔助手、徽章成就

-- ============================================
-- 1. positions 表新增游戏状态字段
-- ============================================
ALTER TABLE positions ADD COLUMN game_state TEXT;

-- ============================================
-- 2. 做T后悔记录表 - 记录"该卖没卖"的事件
-- ============================================
CREATE TABLE IF NOT EXISTS t_regrets (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    stock_code TEXT NOT NULL,
    stock_name TEXT NOT NULL,
    position_id INTEGER,
    peak_profit REAL NOT NULL,       -- 最高浮盈金额
    peak_profit_rate REAL NOT NULL,  -- 最高浮盈比例
    final_profit REAL NOT NULL,      -- 实际卖出盈亏
    regret_amount REAL NOT NULL,     -- 后悔金额（peak - final）
    peak_time TEXT NOT NULL,         -- 峰值时间
    sell_time TEXT NOT NULL,         -- 实际卖出时间
    hold_duration_minutes INTEGER,   -- 犹豫时长（分钟）
    notes TEXT,
    created_at TEXT DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_t_regrets_stock ON t_regrets(stock_code);
CREATE INDEX IF NOT EXISTS idx_t_regrets_date ON t_regrets(created_at);

-- ============================================
-- 3. 徽章记录表 - 成就系统
-- ============================================
CREATE TABLE IF NOT EXISTS badges (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    badge_key TEXT NOT NULL UNIQUE,  -- 徽章唯一标识（如 "t_apprentice"）
    badge_name TEXT NOT NULL,        -- 徽章名称
    category TEXT NOT NULL,          -- 分类（holding/t/punishment/milestone）
    rarity TEXT NOT NULL,            -- 稀有度（common/rare/epic/legendary）
    is_seasonal INTEGER DEFAULT 0,   -- 是否赛季徽章
    season TEXT,                     -- 赛季标识（如 "S1"）
    unlocked_at TEXT,                -- 解锁时间
    progress REAL DEFAULT 0,         -- 当前进度 0-1
    is_unlocked INTEGER DEFAULT 0,   -- 是否已解锁
    created_at TEXT DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_badges_key ON badges(badge_key);
CREATE INDEX IF NOT EXISTS idx_badges_unlocked ON badges(is_unlocked);

-- ============================================
-- 4. 初始化徽章数据 - 21个徽章
-- ============================================

-- 持仓成就 - holding 类
INSERT OR IGNORE INTO badges (badge_key, badge_name, category, rarity, is_seasonal) VALUES
    ('three_day_zen', '三日禅', 'holding', 'common', 0),
    ('weekly_player', '周更选手', 'holding', 'common', 0),
    ('monthly_holder', '月度人', 'holding', 'rare', 0),
    ('quarterly_holder', '季度选手', 'holding', 'rare', 0),
    ('value_investor', '价值投资者', 'holding', 'epic', 0),
    ('heirloom', '传家宝', 'holding', 'legendary', 0);

-- 做T成就 - t 类
INSERT OR IGNORE INTO badges (badge_key, badge_name, category, rarity, is_seasonal) VALUES
    ('t_apprentice', 'T 学徒', 't', 'common', 0),
    ('scissor_hand', '剪刀手', 't', 'rare', 0),
    ('lightning_hand', '闪电手', 't', 'rare', 1),  -- 赛季重置
    ('sharpshooter', '神枪手', 't', 'epic', 1),    -- 赛季重置
    ('discipline_master', '纪律大师', 't', 'epic', 1),  -- 赛季重置
    ('t_king', 'T 王', 't', 'epic', 0),
    ('perfect_t', '完美 T', 't', 'legendary', 0),
    ('perpetual_motion', '永动机', 't', 'legendary', 0);

-- 惩戒徽章 - punishment 类
INSERT OR IGNORE INTO badges (badge_key, badge_name, category, rarity, is_seasonal) VALUES
    ('snail_hand', '蜗牛手', 'punishment', 'common', 0),
    ('honor_shareholder', '荣誉股东', 'punishment', 'rare', 0),
    ('roller_coaster', '过山车', 'punishment', 'rare', 0);

-- 里程碑成就 - milestone 类
INSERT OR IGNORE INTO badges (badge_key, badge_name, category, rarity, is_seasonal) VALUES
    ('hundred_trades', '百交易', 'milestone', 'rare', 0),
    ('ten_k_profit', '万盈利', 'milestone', 'epic', 0),
    ('collector', '收藏家', 'milestone', 'epic', 0),
    ('farm_owner', '农场主', 'milestone', 'legendary', 0);

-- ============================================
-- 5. 游戏化开关配置 - 复用 system_config 表
-- ============================================
INSERT OR IGNORE INTO system_config (config_key, config_value, config_type, description)
VALUES
    ('game_investment_tree_enabled', 'false', 'boolean', '启用投资树视觉展示'),
    ('game_t_bird_enabled', 'false', 'boolean', '启用T仔做T提醒'),
    ('game_badges_enabled', 'false', 'boolean', '启用徽章成就系统');

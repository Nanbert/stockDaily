//! 数据库查询常量
//! 把重复使用的 SQL 语句集中管理，便于维护

// ========== trades 表 ==========
pub const SQL_GET_TRADE_BY_ID: &str = r#"
    SELECT id, stock_code, stock_name, trade_type, trade_date, quantity, price,
           amount, commission, stamp_tax, transfer_fee, net_amount, realized_pnl,
           is_t_trade, t_pair_id, notes, created_at, updated_at,
           trade_set_id, trade_category, paired_quantity, unpaired_quantity
    FROM trades WHERE id = ?
"#;

pub const SQL_GET_TRADES_BY_SET_ID: &str = r#"
    SELECT id, stock_code, stock_name, trade_type, trade_date, quantity, price,
           amount, commission, stamp_tax, transfer_fee, net_amount, realized_pnl,
           is_t_trade, t_pair_id, notes, created_at, updated_at,
           trade_set_id, trade_category, paired_quantity, unpaired_quantity
    FROM trades WHERE trade_set_id = ? ORDER BY trade_date ASC, id ASC
"#;

// ========== trade_sets 表 ==========
pub const SQL_GET_TRADE_SET_BY_ID: &str = r#"
    SELECT id, stock_code, stock_name, start_date, end_date, status,
           current_quantity, avg_cost, total_buy_quantity, total_sell_quantity,
           total_buy_amount, total_sell_amount, total_commission, total_stamp_tax,
           total_transfer_fee, net_profit, profit_rate, total_t_pnl, t_count,
           t_success_count, buy_count, sell_count, hold_days,
           notes, indicator_stats, created_at, updated_at, closed_at
    FROM trade_sets WHERE id = ?
"#;

pub const SQL_GET_OPEN_TRADE_SET_BY_STOCK: &str = r#"
    SELECT id, stock_code, stock_name, start_date, end_date, status,
           current_quantity, avg_cost, total_buy_quantity, total_sell_quantity,
           total_buy_amount, total_sell_amount, total_commission, total_stamp_tax,
           total_transfer_fee, net_profit, profit_rate, total_t_pnl, t_count,
           t_success_count, buy_count, sell_count, hold_days,
           notes, indicator_stats, created_at, updated_at, closed_at
    FROM trade_sets WHERE stock_code = ? AND status = 'OPEN'
"#;

pub const SQL_GET_ALL_TRADE_SETS: &str = r#"
    SELECT id, stock_code, stock_name, start_date, end_date, status,
           current_quantity, avg_cost, total_buy_quantity, total_sell_quantity,
           total_buy_amount, total_sell_amount, total_commission, total_stamp_tax,
           total_transfer_fee, net_profit, profit_rate, total_t_pnl, t_count,
           t_success_count, buy_count, sell_count, hold_days,
           notes, indicator_stats, created_at, updated_at, closed_at
    FROM trade_sets WHERE 1=1
"#;

// ========== trade_set_operations 表 ==========
pub const SQL_GET_OPERATIONS_BY_SET_ID: &str = r#"
    SELECT id, trade_set_id, original_trade_id, trade_type, trade_category,
           trade_date, quantity, price, amount, commission, stamp_tax,
           transfer_fee, t_pnl, t_pair_id, created_at
    FROM trade_set_operations WHERE trade_set_id = ? ORDER BY trade_date ASC, id ASC
"#;

// ========== positions 视图 ==========
pub const SQL_GET_ALL_POSITIONS: &str = r#"
    SELECT
        id, stock_code, stock_name, current_quantity as quantity,
        avg_cost, total_buy_amount as total_investment,
        net_profit as total_realized_pnl, total_t_pnl,
        t_count, t_success_count,
        start_date as first_buy_date, updated_at as last_trade_date,
        created_at, updated_at
    FROM trade_sets
    WHERE status = 'OPEN'
    ORDER BY updated_at DESC
"#;

pub const SQL_GET_POSITION_BY_STOCK: &str = r#"
    SELECT
        id, stock_code, stock_name, current_quantity as quantity,
        avg_cost, total_buy_amount as total_investment,
        net_profit as total_realized_pnl, total_t_pnl,
        t_count, t_success_count,
        start_date as first_buy_date, updated_at as last_trade_date,
        created_at, updated_at
    FROM trade_sets
    WHERE stock_code = ? AND status = 'OPEN'
"#;

// ========== t_trade_pairs 表 ==========
pub const SQL_GET_T_PAIRS_BY_SET: &str = r#"
    SELECT
        p.id, p.stock_code, p.t_date,
        p.buy_trade_id, p.sell_trade_id,
        p.t_quantity, p.t_pnl, p.t_cost, p.created_at,
        b.trade_date as buy_date, b.price as buy_price,
        b.commission as buy_commission, b.transfer_fee as buy_transfer_fee,
        s.trade_date as sell_date, s.price as sell_price,
        s.commission as sell_commission, s.stamp_tax as sell_stamp_tax,
        s.transfer_fee as sell_transfer_fee
    FROM t_trade_pairs p
    JOIN trades b ON p.buy_trade_id = b.id
    JOIN trades s ON p.sell_trade_id = s.id
    WHERE p.trade_set_id = ?
    ORDER BY p.t_date ASC, p.id ASC
"#;

// ========== quotes 表 ==========
pub const SQL_GET_ACTIVE_QUOTES: &str = r#"
    SELECT id, content, is_active, created_at
    FROM quotes WHERE is_active = 1 ORDER BY created_at ASC
"#;

pub const SQL_GET_RANDOM_QUOTE: &str = r#"
    SELECT id, content, is_active, created_at
    FROM quotes WHERE is_active = 1 ORDER BY RANDOM() LIMIT 1
"#;

pub const SQL_CREATE_QUOTE: &str = r#"
    INSERT INTO quotes (content) VALUES (?)
    RETURNING id, content, is_active, created_at
"#;

pub const SQL_DELETE_QUOTE: &str = r#"
    UPDATE quotes SET is_active = 0 WHERE id = ?
"#;

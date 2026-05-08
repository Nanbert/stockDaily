use crate::db::models::{TTradePair, TPairWithDetail, TradeType};
use crate::db::queries;
use crate::services::trade_set_service::TradeSetService;
use crate::services::position_service::update_t_stats_tx;
use crate::utils::error::{AppError, Result};
use chrono::Local;
use sqlx::{SqlitePool, SqliteConnection};

/// 获取所有做T配对（支持按股票筛选）
pub async fn get_t_trade_pairs(
    pool: &SqlitePool,
    stock_code: Option<String>,
) -> Result<Vec<TTradePair>> {
    let sql = if stock_code.is_some() {
        "SELECT * FROM t_trade_pairs WHERE stock_code = ? ORDER BY t_date DESC"
    } else {
        "SELECT * FROM t_trade_pairs ORDER BY t_date DESC"
    };

    let mut query = sqlx::query_as::<_, TTradePair>(sql);
    if let Some(sc) = stock_code {
        query = query.bind(sc);
    }

    let pairs = query.fetch_all(pool).await?;
    Ok(pairs)
}

/// 获取某个交易集的做T配对详情
pub async fn get_t_trade_pairs_by_set(
    pool: &SqlitePool,
    trade_set_id: i64,
) -> Result<Vec<TPairWithDetail>> {
    let pairs = sqlx::query_as::<_, TPairWithDetail>(queries::SQL_GET_T_PAIRS_BY_SET)
        .bind(trade_set_id)
        .fetch_all(pool)
        .await?;

    Ok(pairs)
}

/// 创建做T配对
pub async fn create_t_pair(
    pool: &SqlitePool,
    stock_code: &str,
    buy_trade_id: i64,
    sell_trade_id: i64,
    notes: Option<String>,
) -> Result<TTradePair> {
    if stock_code.trim().is_empty() {
        return Err(AppError::Validation("股票代码不能为空".to_string()));
    }
    if buy_trade_id <= 0 {
        return Err(AppError::Validation("买入交易ID无效".to_string()));
    }
    if sell_trade_id <= 0 {
        return Err(AppError::Validation("卖出交易ID无效".to_string()));
    }
    if buy_trade_id == sell_trade_id {
        return Err(AppError::Validation("买入和卖出交易不能相同".to_string()));
    }

    let mut tx = pool.begin().await?;

    let buy = get_trade_quantity_price_tx(&mut *tx, buy_trade_id, TradeType::Buy).await?
        .ok_or_else(|| AppError::NotFound("Buy trade not found".to_string()))?;

    let sell = get_trade_quantity_price_tx(&mut *tx, sell_trade_id, TradeType::Sell).await?
        .ok_or_else(|| AppError::NotFound("Sell trade not found".to_string()))?;

    let t_quantity = buy.0.min(sell.0);
    let t_pnl = t_quantity * (sell.1 - buy.1);
    let t_cost = if buy.1 > 0.0 {
        (sell.1 - buy.1).abs() / buy.1
    } else {
        0.0
    };

    let t_date = buy.2.clone();
    let trade_set_id = buy.3.or(sell.3);
    let now = Local::now().to_rfc3339();

    let id = create_with_notes_tx(
        &mut *tx,
        stock_code,
        &t_date,
        buy_trade_id,
        sell_trade_id,
        t_quantity,
        t_pnl,
        t_cost,
        notes.as_deref(),
        trade_set_id,
        &now,
    ).await?;

    mark_trade_as_t_tx(&mut *tx, id, buy_trade_id, sell_trade_id).await?;

    update_t_stats_tx(&mut *tx, stock_code, t_pnl, t_pnl > 0.0).await?;

    if let Some(set_id) = trade_set_id {
        TradeSetService::update_set_stats_tx(&mut *tx, set_id).await?;
    }

    let pair = sqlx::query_as::<_, TTradePair>("SELECT * FROM t_trade_pairs WHERE id = ?")
        .bind(id)
        .fetch_one(&mut *tx)
        .await?;

    tx.commit().await?;

    Ok(pair)
}

/// 删除做T配对
pub async fn delete_t_pair(pool: &SqlitePool, pair_id: i64) -> Result<()> {
    let mut tx = pool.begin().await?;

    let pair = get_pair_by_id_tx(&mut *tx, pair_id).await?;

    if let Some(p) = pair {
        unmark_trade_as_t_tx(&mut *tx, p.buy_trade_id, p.sell_trade_id).await?;
        delete_pair_tx(&mut *tx, pair_id).await?;
        update_t_stats_tx(&mut *tx, &p.stock_code, -p.t_pnl, false).await?;

        if let Some(set_id) = p.trade_set_id {
            TradeSetService::update_set_stats_tx(&mut *tx, set_id).await?;
        }
    }

    tx.commit().await?;

    Ok(())
}

// ========== 内部数据库操作函数 ==========

/// 获取交易的数量和价格
async fn get_trade_quantity_price_tx(
    tx: &mut SqliteConnection,
    trade_id: i64,
    trade_type: TradeType,
) -> Result<Option<(f64, f64, String, Option<i64>)>> {
    let result = sqlx::query_as(
        "SELECT quantity, price, trade_date, trade_set_id FROM trades WHERE id = ? AND trade_type = ?"
    )
    .bind(trade_id)
    .bind(trade_type)
    .fetch_optional(tx)
    .await?;

    Ok(result)
}

/// 创建做T配对
async fn create_with_notes_tx(
    tx: &mut SqliteConnection,
    stock_code: &str,
    t_date: &str,
    buy_trade_id: i64,
    sell_trade_id: i64,
    t_quantity: f64,
    t_pnl: f64,
    t_cost: f64,
    notes: Option<&str>,
    trade_set_id: Option<i64>,
    now: &str,
) -> Result<i64> {
    let id = sqlx::query(
        r#"
        INSERT INTO t_trade_pairs (
            stock_code, t_date, buy_trade_id, sell_trade_id,
            t_quantity, t_pnl, t_cost, notes, trade_set_id, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        "#
    )
    .bind(stock_code)
    .bind(t_date)
    .bind(buy_trade_id)
    .bind(sell_trade_id)
    .bind(t_quantity)
    .bind(t_pnl)
    .bind(t_cost)
    .bind(notes)
    .bind(trade_set_id)
    .bind(now)
    .execute(tx)
    .await?
    .last_insert_rowid();

    Ok(id)
}

/// 标记交易为做T
async fn mark_trade_as_t_tx(
    tx: &mut SqliteConnection,
    pair_id: i64,
    buy_trade_id: i64,
    sell_trade_id: i64,
) -> Result<()> {
    sqlx::query(
        "UPDATE trades SET is_t_trade = 1, t_pair_id = ? WHERE id IN (?, ?)"
    )
    .bind(pair_id)
    .bind(buy_trade_id)
    .bind(sell_trade_id)
    .execute(tx)
    .await?;

    Ok(())
}

/// 取消交易的做T标记
async fn unmark_trade_as_t_tx(
    tx: &mut SqliteConnection,
    buy_trade_id: i64,
    sell_trade_id: i64,
) -> Result<()> {
    sqlx::query(
        "UPDATE trades SET is_t_trade = 0, t_pair_id = NULL WHERE id IN (?, ?)"
    )
    .bind(buy_trade_id)
    .bind(sell_trade_id)
    .execute(tx)
    .await?;

    Ok(())
}

/// 根据ID获取做T配对
async fn get_pair_by_id_tx(
    tx: &mut SqliteConnection,
    id: i64,
) -> Result<Option<TTradePair>> {
    let pair = sqlx::query_as::<_, TTradePair>(
        "SELECT * FROM t_trade_pairs WHERE id = ?"
    )
    .bind(id)
    .fetch_optional(tx)
    .await?;

    Ok(pair)
}

/// 删除做T配对
async fn delete_pair_tx(tx: &mut SqliteConnection, id: i64) -> Result<()> {
    sqlx::query("DELETE FROM t_trade_pairs WHERE id = ?")
        .bind(id)
        .execute(tx)
        .await?;

    Ok(())
}
